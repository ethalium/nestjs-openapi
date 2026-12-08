import type { OpenApiDocument } from '../interfaces/document.interface.js';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { OpenApiVersion } from '../openapi.constants.js';
import type { OpenApiConversionOptions } from '../openapi.converter.js';
import {
  assertForwardVersion,
  resolveOpenApiVersion,
} from '../utils/version.utils.js';
import { at, isDocumentObject, type DocumentObject } from './path-operations.js';
import { walkConversion } from './walk-document.js';

type Report = (
  code: 'typeless-nullable' | 'ambiguous-binary',
  message: string,
  path: string,
) => void;
type Move = (from: string, to: string) => void;

const annotations = new Set([
  '$id',
  '$anchor',
  '$dynamicAnchor',
  '$defs',
  'definitions',
  '$comment',
  'title',
  'description',
  'default',
  'deprecated',
  'readOnly',
  'writeOnly',
  'example',
  'examples',
  'externalDocs',
  'xml',
  'discriminator',
]);

/** Converts a 3.0 document to 3.1, preserving the historical 3.1.0 default. */
export function convertOpenApi30To31(
  document: OpenAPIObject,
  target?: OpenApiVersion,
  options?: OpenApiConversionOptions,
): OpenApiDocument {
  const source = resolveOpenApiVersion(document.openapi);
  const destination = resolveOpenApiVersion(target ?? '3.1.0', 'target');
  if (target !== undefined || source.family !== destination.family) {
    assertForwardVersion(source, destination);
  }
  if (
    destination.family !== '3.1' ||
    (source.family !== '3.0' && source.family !== '3.1')
  ) {
    throw new Error(
      `Cannot upgrade OpenAPI ${source.exact} to ${destination.exact} with the 3.0 to 3.1 converter.`,
    );
  }
  if (source.family === '3.1') {
    return target === undefined || source.exact === destination.exact
      ? document
      : { ...structuredClone(document), openapi: destination.exact };
  }
  const upgraded = JSON.parse(JSON.stringify(document)) as OpenAPIObject;
  const report: Report = (code, message, path) =>
    options?.onDiagnostic?.({
      code,
      message,
      path: '#' + path,
      sourceVersion: source.exact,
      targetVersion: destination.exact,
    });

  walkConversion(upgraded, {
    source: source.exact,
    target: destination.exact,
    upgradeSchema(schema, location, move) {
      upgradeExclusiveLimit(schema, 'minimum', location);
      upgradeExclusiveLimit(schema, 'maximum', location);
      upgradeExample(schema, location, move);
      upgradeNullable(
        schema,
        location,
        options?.nullableMode ?? 'compatibility',
        report,
        move,
      );
      if (
        schema.type === 'string' ||
        (Array.isArray(schema.type) && schema.type.includes('string'))
      ) {
        if (schema.format === 'byte' || schema.format === 'base64') {
          if (
            schema.contentEncoding === undefined ||
            schema.contentEncoding === 'base64'
          ) {
            schema.contentEncoding = 'base64';
            delete schema.format;
          }
        } else if (schema.format === 'binary') {
          report(
            'ambiguous-binary',
            'Retained the legacy binary format because its wire representation or constraints require manual review.',
            location,
          );
        }
      }
    },
    upgradeMedia(media, type) {
      upgradeMediaBinary(media, type, document);
    },
  });
  upgraded.openapi = destination.exact;
  return upgraded;
}

function upgradeExclusiveLimit(
  schema: DocumentObject,
  limit: 'minimum' | 'maximum',
  location: string,
): void {
  const key = limit === 'minimum' ? 'exclusiveMinimum' : 'exclusiveMaximum';
  if (!Object.hasOwn(schema, key)) return;
  const exclusive = schema[key];
  if (typeof exclusive === 'number' && Number.isFinite(exclusive)) return;
  if (exclusive === false) {
    delete schema[key];
    return;
  }
  const boundary = schema[limit];
  if (
    exclusive !== true ||
    typeof boundary !== 'number' ||
    !Number.isFinite(boundary)
  ) {
    throw new Error(
      `Cannot convert #${at(location, key)}: expected a boolean with a numeric ${limit} when true, or an existing finite number.`,
    );
  }
  schema[key] = boundary;
  delete schema[limit];
}

function upgradeExample(
  schema: DocumentObject,
  location: string,
  move: Move,
): void {
  if (!Object.hasOwn(schema, 'example')) return;
  const examples = schema.examples;
  if (examples !== undefined && !Array.isArray(examples)) {
    throw new Error(
      `Cannot convert #${at(location, 'examples')}: Schema Object examples must be an array.`,
    );
  }
  const values: unknown[] = Array.isArray(examples) ? examples : [];
  schema.examples = [...values, schema.example];
  move(at(location, 'example'), at(at(location, 'examples'), values.length));
  delete schema.example;
}

function upgradeNullable(
  schema: DocumentObject,
  location: string,
  mode: NonNullable<OpenApiConversionOptions['nullableMode']>,
  report: Report,
  move: Move,
): void {
  if (!Object.hasOwn(schema, 'nullable')) return;
  if (typeof schema.nullable !== 'boolean') {
    throw new Error(
      `Cannot convert #${at(location, 'nullable')}: expected a boolean.`,
    );
  }
  const nullable = schema.nullable;
  delete schema.nullable;
  if (!nullable) return;

  if (typeof schema.type === 'string') {
    if (schema.type !== 'null') schema.type = [schema.type, 'null'];
  } else if (Array.isArray(schema.type)) {
    const types: unknown[] = schema.type;
    if (!types.includes('null')) schema.type = [...types, 'null'];
  } else if (
    mode === 'compatibility' &&
    !Object.hasOwn(schema, 'type') &&
    Array.isArray(schema.allOf) &&
    schema.allOf.length === 1 &&
    isDocumentObject(schema.allOf[0]) &&
    typeof schema.allOf[0].$ref === 'string' &&
    Object.keys(schema).every(
      (key) => key === 'allOf' || annotations.has(key) || key.startsWith('x-'),
    )
  ) {
    // Older versions recognized typeless nullable compositions generated by NestJS.
    const branch = at(at(location, 'anyOf'), 0);
    move(at(location, 'allOf'), at(branch, 'allOf'));
    schema.anyOf = [{ allOf: schema.allOf }, { type: 'null' }];
    delete schema.allOf;
    report(
      'typeless-nullable',
      'Interpreted a typeless nullable composition as accepting null.',
      location,
    );
  }
}

function simpleBinary(schema: DocumentObject): boolean {
  return (
    schema.type === 'string' &&
    schema.format === 'binary' &&
    Object.keys(schema).every(
      (key) =>
        key === 'type' ||
        key === 'format' ||
        key === 'contentMediaType' ||
        annotations.has(key) ||
        key.startsWith('x-'),
    )
  );
}

function resolveComponentSchema(
  value: unknown,
  document: OpenAPIObject,
): DocumentObject | undefined {
  const seen = new Set<string>();
  while (isDocumentObject(value)) {
    const ref = value.$ref;
    if (typeof ref !== 'string') return value;
    if (!ref.startsWith('#/components/schemas/') || seen.has(ref)) return;
    let key: string;
    try {
      key = decodeURIComponent(ref.slice('#/components/schemas/'.length));
    } catch {
      return;
    }
    if (key.includes('/')) return;
    key = key.replaceAll('~1', '/').replaceAll('~0', '~');
    const schemas = document.components?.schemas;
    if (!schemas || !Object.hasOwn(schemas, key)) return;
    seen.add(ref);
    value = schemas[key];
  }
}

function upgradeMediaBinary(
  media: DocumentObject,
  type: string,
  document: OpenAPIObject,
): void {
  const schema = media.schema;
  if (!isDocumentObject(schema) || '$schema' in schema) return;
  const mime = type.split(';')[0].trim().toLowerCase();
  if (mime.startsWith('multipart/')) {
    if (!isDocumentObject(schema.properties) || '$ref' in schema) return;
    for (const [name, property] of Object.entries(schema.properties)) {
      if (!isDocumentObject(property) || '$schema' in property) continue;
      const shape = resolveComponentSchema(property, document);
      const item = shape?.type === 'array' ? shape.items : property;
      const binary = resolveComponentSchema(item, document);
      if (
        !binary ||
        '$schema' in binary ||
        binary.type !== 'string' ||
        !['byte', 'binary'].includes(String(binary.format))
      )
        continue;

      const encodingMap = isDocumentObject(media.encoding)
        ? media.encoding
        : {};
      const encoding = Object.hasOwn(encodingMap, name)
        ? encodingMap[name]
        : undefined;
      const inline =
        shape === property &&
        isDocumentObject(item) &&
        !('$ref' in item) &&
        !('$schema' in item);
      if (inline && simpleBinary(item)) {
        delete item.type;
        delete item.format;
        if (
          item.contentMediaType === undefined &&
          (!isDocumentObject(encoding) || encoding.contentType === undefined)
        ) {
          item.contentMediaType = 'application/octet-stream';
        }
      } else if (
        encoding === undefined ||
        (isDocumentObject(encoding) && encoding.contentType === undefined)
      ) {
        // Preserve the 3.0 per-part default for byte formats and referenced or constrained files.
        media.encoding = {
          ...encodingMap,
          [name]: {
            ...(isDocumentObject(encoding) ? encoding : {}),
            contentType: binary.contentMediaType ?? 'application/octet-stream',
          },
        };
      }
    }
    return;
  }

  // The format alone cannot distinguish raw binary from data embedded in a text format.
  const rawMedia =
    /^(?:image|audio|video|font)\/[^*]+$/.test(mime) ||
    ['application/octet-stream', 'application/pdf', 'application/zip'].includes(
      mime,
    );
  if (
    rawMedia &&
    !mime.endsWith('+xml') &&
    !mime.endsWith('+json') &&
    simpleBinary(schema)
  ) {
    delete schema.type;
    delete schema.format;
  }
}
