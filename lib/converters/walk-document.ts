import type { OpenAPIObject } from '@nestjs/swagger';
import { EXTENSIONS, type OpenApiVersion } from '../openapi.constants.js';
import {
  at,
  convertPathOperations,
  isDocumentObject,
  type DocumentObject,
} from './path-operations.js';

const schemaMaps = [
  'properties',
  'patternProperties',
  'dependentSchemas',
  '$defs',
  'definitions',
  'dependencies',
];
const schemaChildren = [
  'additionalProperties',
  'additionalItems',
  'unevaluatedProperties',
  'propertyNames',
  'items',
  'contains',
  'unevaluatedItems',
  'contentSchema',
  'not',
  'if',
  'then',
  'else',
];
const schemaArrays = ['prefixItems', 'allOf', 'anyOf', 'oneOf'];
const webhookMethods = new Set([
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
  'query',
]);

type Visitor = (value: unknown, location: string) => void;

interface WalkOptions {
  source: OpenApiVersion;
  target: OpenApiVersion;
  upgradeSchema?: (
    schema: DocumentObject,
    location: string,
    move: (from: string, to: string) => void,
  ) => void;
  upgradeMedia?: (
    media: DocumentObject,
    mediaType: string,
    location: string,
  ) => void;
}

/** Walks only OpenAPI object positions, retaining paths for errors and moved references. */
/** @internal */
export function walkConversion(
  document: OpenAPIObject,
  options: WalkOptions,
): void {
  const { source, target, upgradeSchema, upgradeMedia } = options;
  // Swagger's public type predates some fields. Narrow dynamic fields at each visit.
  const root: unknown = document;
  if (!isDocumentObject(root)) return;
  const moves: [string, string][] = [];
  const references: [DocumentObject, string][] = [];
  const upgrading30 = source.startsWith('3.0.');
  const documentDialect = typeof root.jsonSchemaDialect === 'string';

  function move(from: string, to: string): void {
    if (from !== to) moves.push([from, to]);
  }

  function visitMap(
    value: unknown,
    location: string,
    visit: Visitor,
    skipExtensions = false,
  ): void {
    if (!isDocumentObject(value)) return;
    for (const [key, entry] of Object.entries(value)) {
      if (!skipExtensions || !key.startsWith('x-'))
        visit(entry, at(location, key));
    }
  }

  function visitArray(value: unknown, location: string, visit: Visitor): void {
    if (Array.isArray(value)) {
      value.forEach((entry: unknown, index) =>
        visit(entry, at(location, index)),
      );
    }
  }

  function reference(value: DocumentObject, key = '$ref'): void {
    const ref = value[key];
    if (typeof ref === 'string' && ref.startsWith('#'))
      references.push([value, key]);
  }

  function objectReference(value: DocumentObject): boolean {
    if (!Object.hasOwn(value, '$ref')) return false;
    reference(value);
    if (upgrading30) {
      // Siblings were ignored in 3.0. In particular summary and description would become active.
      delete value.summary;
      delete value.description;
    }
    return true;
  }

  function visitSchema(
    value: unknown,
    location: string,
    explicitDialect = documentDialect,
    resource = false,
  ): void {
    if (!isDocumentObject(value)) return;
    const hasDialect = explicitDialect || typeof value.$schema === 'string';
    const ownResource = resource || typeof value.$id === 'string';
    if (!ownResource) {
      reference(value);
      reference(value, '$dynamicRef');
    }
    if (upgrading30 && !hasDialect && Object.hasOwn(value, '$ref')) {
      for (const key of Object.keys(value)) {
        if (key !== '$ref' && !key.startsWith('x-')) delete value[key];
      }
      return;
    }

    const child: Visitor = (schema, path) =>
      visitSchema(schema, path, hasDialect, ownResource);
    for (const key of schemaMaps)
      visitMap(value[key], at(location, key), child);
    for (const key of schemaChildren) child(value[key], at(location, key));
    for (const key of schemaArrays)
      visitArray(value[key], at(location, key), child);
    visitArray(value.items, at(location, 'items'), child);

    if (isDocumentObject(value.discriminator) && !ownResource) {
      const { mapping } = value.discriminator;
      if (isDocumentObject(mapping)) {
        for (const key of Object.keys(mapping)) reference(mapping, key);
      }
      reference(value.discriminator, 'defaultMapping');
    }
    if (!hasDialect) upgradeSchema?.(value, location, move);
  }

  function visitMedia(
    value: unknown,
    location: string,
    mediaType?: string,
  ): void {
    if (!isDocumentObject(value) || objectReference(value)) return;
    if (mediaType !== undefined && !documentDialect)
      upgradeMedia?.(value, mediaType, location);
    visitSchema(value.schema, at(location, 'schema'));
    visitSchema(value.itemSchema, at(location, 'itemSchema'));
    visitMap(value.encoding, at(location, 'encoding'), visitEncoding);
    visitArray(
      value.prefixEncoding,
      at(location, 'prefixEncoding'),
      visitEncoding,
    );
    visitEncoding(value.itemEncoding, at(location, 'itemEncoding'));
    visitMap(value.examples, at(location, 'examples'), visitExample);
  }

  function visitEncoding(value: unknown, location: string): void {
    if (!isDocumentObject(value)) return;
    visitMap(value.headers, at(location, 'headers'), visitParameter);
    visitMap(value.encoding, at(location, 'encoding'), visitEncoding);
    visitArray(
      value.prefixEncoding,
      at(location, 'prefixEncoding'),
      visitEncoding,
    );
    visitEncoding(value.itemEncoding, at(location, 'itemEncoding'));
  }

  function visitContent(value: DocumentObject, location: string): void {
    if (!isDocumentObject(value.content)) return;
    for (const [type, media] of Object.entries(value.content)) {
      visitMedia(media, at(at(location, 'content'), type), type);
    }
  }

  function visitParameter(value: unknown, location: string): void {
    if (!isDocumentObject(value) || objectReference(value)) return;
    visitSchema(value.schema, at(location, 'schema'));
    visitContent(value, location);
    visitMap(value.examples, at(location, 'examples'), visitExample);
  }

  function visitBody(value: unknown, location: string): void {
    if (isDocumentObject(value) && !objectReference(value))
      visitContent(value, location);
  }

  function visitResponse(value: unknown, location: string): void {
    if (!isDocumentObject(value) || objectReference(value)) return;
    visitContent(value, location);
    visitMap(value.headers, at(location, 'headers'), visitParameter);
    visitMap(value.links, at(location, 'links'), visitLink);
  }

  function visitLink(value: unknown): void {
    if (isDocumentObject(value) && !objectReference(value))
      reference(value, 'operationRef');
  }

  function visitExample(value: unknown): void {
    if (isDocumentObject(value)) objectReference(value);
  }

  function visitCallback(value: unknown, location: string): void {
    if (isDocumentObject(value) && !objectReference(value))
      visitMap(value, location, visitPathItem, true);
  }

  function visitPathItem(value: unknown, location: string): void {
    if (!isDocumentObject(value)) return;
    reference(value);
    visitArray(value.parameters, at(location, 'parameters'), visitParameter);
    for (const [path, operation] of convertPathOperations(
      value,
      location,
      source,
      target,
      move,
    )) {
      visitArray(operation.parameters, at(path, 'parameters'), visitParameter);
      visitBody(operation.requestBody, at(path, 'requestBody'));
      visitMap(operation.responses, at(path, 'responses'), visitResponse, true);
      visitMap(operation.callbacks, at(path, 'callbacks'), visitCallback);
    }
  }

  if (upgrading30) {
    const webhooks = root['x-webhooks'];
    if (
      isDocumentObject(webhooks) &&
      Object.values(webhooks).every(isWebhookPath)
    ) {
      if (root.webhooks !== undefined && !isDocumentObject(root.webhooks)) {
        throw new Error(
          'Cannot migrate #/x-webhooks: #/webhooks must be an object.',
        );
      }
      const native = isDocumentObject(root.webhooks) ? root.webhooks : {};
      for (const key of Object.keys(webhooks)) {
        if (Object.hasOwn(native, key)) {
          throw new Error(
            `Cannot convert OpenAPI ${source} to ${target}: conflicting webhook at #${at('/webhooks', key)}.`,
          );
        }
        move(at('/x-webhooks', key), at('/webhooks', key));
      }
      if (Object.keys(webhooks).length)
        root.webhooks = { ...native, ...webhooks };
      delete root['x-webhooks'];
    }
  }

  if (isDocumentObject(root.paths)) {
    for (const [path, item] of Object.entries(root.paths)) {
      if (path.startsWith('/')) visitPathItem(item, at('/paths', path));
    }
  }
  visitMap(root.webhooks, '/webhooks', visitPathItem);
  if (isDocumentObject(root.components)) {
    const visitors: Record<string, Visitor> = {
      schemas: visitSchema,
      parameters: visitParameter,
      headers: visitParameter,
      requestBodies: visitBody,
      responses: visitResponse,
      links: visitLink,
      callbacks: visitCallback,
      pathItems: visitPathItem,
      mediaTypes: visitMedia,
      examples: visitExample,
      securitySchemes: visitExample,
    };
    for (const [field, visit] of Object.entries(visitors)) {
      visitMap(root.components[field], at('/components', field), visit);
    }
  }

  if (!moves.length) return;
  for (const [object, key] of references) {
    const value = object[key];
    if (typeof value !== 'string') continue;
    let pointer: string;
    try {
      pointer = decodeURIComponent(value.slice(1));
    } catch {
      continue;
    }
    const original = pointer;
    for (const [from, to] of moves) {
      if (pointer === from || pointer.startsWith(`${from}/`))
        pointer = to + pointer.slice(from.length);
    }
    if (pointer !== original) {
      object[key] = '#' + pointer.split('/').map(encodeURIComponent).join('/');
    }
  }
}

function isWebhookPath(item: unknown): boolean {
  if (!isDocumentObject(item) || !Object.keys(item).length) return false;
  const hasOperation =
    typeof item.$ref === 'string' ||
    Object.keys(item).some(
      (key) =>
        webhookMethods.has(key.toLowerCase()) ||
        key === 'additionalOperations' ||
        key === EXTENSIONS.ADDITIONAL_OPERATIONS,
    );
  return (
    hasOperation &&
    Object.entries(item).every(([key, value]) => {
      if (key === '$ref' || key === 'summary' || key === 'description')
        return typeof value === 'string';
      if (key === 'parameters' || key === 'servers')
        return Array.isArray(value);
      if (webhookMethods.has(key.toLowerCase()))
        return isWebhookOperation(value);
      if (
        key === 'additionalOperations' ||
        key === EXTENSIONS.ADDITIONAL_OPERATIONS
      ) {
        return (
          isDocumentObject(value) &&
          Object.values(value).every(isWebhookOperation)
        );
      }
      return key.startsWith('x-');
    })
  );
}

function isWebhookOperation(value: unknown): boolean {
  return (
    isDocumentObject(value) &&
    !('$ref' in value) &&
    isDocumentObject(value.responses) &&
    Object.keys(value.responses).some((status) =>
      /^(?:default|[1-5](?:[0-9]{2}|XX))$/.test(status),
    )
  );
}
