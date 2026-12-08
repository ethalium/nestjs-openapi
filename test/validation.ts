import type { ErrorObject } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import ajvDraft04 from 'ajv-draft-04';
import type { AnySchema, ValidateFunction } from 'ajv';
import { readFileSync } from 'node:fs';
import { EXTENSIONS, OPENAPI_VERSIONS } from '../lib/openapi.constants.js';
import { isDocumentObject } from '../lib/converters/path-operations.js';

function schema(name: string): AnySchema {
  // The checked-in files are published JSON Schema documents.
  let json = readFileSync(
    new URL(`./fixtures/schemas/${name}.json`, import.meta.url),
    'utf8',
  );
  if (name.endsWith('-structure')) {
    // When validating the bundled base dialect, bind the OAS dynamic reference
    // to the corresponding base subschema explicitly for Ajv's resolver.
    const baseId = name.startsWith('oas-31')
      ? 'https://spec.openapis.org/oas/3.1/schema-base/2026-11-05'
      : 'https://spec.openapis.org/oas/3.2/schema-base/2026-11-12';
    json = json.replaceAll(
      '"$dynamicRef": "#meta"',
      `"$ref": "${baseId}#/$defs/schema"`,
    );
  }
  return JSON.parse(json) as AnySchema;
}

const ajv = new Ajv2020({
  strict: false,
  validateFormats: false,
  allErrors: true,
});
const draft04 = new ajvDraft04.default({
  strict: false,
  validateFormats: false,
  allErrors: true,
});
const validators = new Map<string, ValidateFunction>();

function validatorFor(document: { openapi: string }): ValidateFunction {
  const family = document.openapi.slice(0, 3);
  let validator = validators.get(family);
  if (!validator) {
    if (family === '3.0') {
      validator = draft04.compile(schema('oas-30'));
    } else {
      const prefix = family === '3.1' ? 'oas-31' : 'oas-32';
      ajv.addSchema(schema(prefix + '-structure'));
      ajv.addSchema(schema(prefix + '-meta'));
      ajv.addSchema(schema(prefix + '-dialect'));
      validator = ajv.compile(schema(prefix));
    }
    validators.set(family, validator);
  }
  return validator;
}

export function expectValid(document: { openapi: string }): void {
  const validator = validatorFor(document);
  if (validator(document) !== true) {
    throw new Error(
      JSON.stringify(
        validator.errors?.map(
          ({ instancePath, message, params }: ErrorObject) => ({
            instancePath,
            message,
            params,
          }),
        ),
        null,
        2,
      ),
    );
  }
  expectUniqueOperationIds(document);
}

export function validateDocument(document: { openapi: string }): boolean {
  return validatorFor(document)(document) === true;
}

/** Checks operationId uniqueness across the inline operations in a document. */
export function expectUniqueOperationIds(document: unknown): void {
  if (!isDocumentObject(document)) return;
  const ids = new Set<string>();
  const components = isDocumentObject(document.components)
    ? document.components
    : {};

  function visitCallback(callback: unknown): void {
    if (isDocumentObject(callback) && !('$ref' in callback)) {
      Object.entries(callback)
        .filter(([key]) => !key.startsWith('x-'))
        .forEach(([, path]) => visitPath(path));
    }
  }

  function visitPath(path: unknown): void {
    if (!isDocumentObject(path)) return;
    const methods = OPENAPI_VERSIONS['3.2.0'].allowedOperations.map(
      (operation) => path[operation],
    );
    for (const mapName of [
      EXTENSIONS.ADDITIONAL_OPERATIONS,
      'additionalOperations',
    ]) {
      const map = path[mapName];
      if (isDocumentObject(map)) methods.push(...Object.values(map));
    }
    for (const operation of methods) {
      if (!isDocumentObject(operation)) continue;
      const id = operation.operationId;
      if (typeof id === 'string') {
        if (ids.has(id)) throw new Error(`Duplicate operationId: ${id}`);
        ids.add(id);
      }
      if (isDocumentObject(operation.callbacks)) {
        Object.values(operation.callbacks).forEach(visitCallback);
      }
    }
  }

  for (const group of [
    document.paths,
    document.webhooks,
    components.pathItems,
  ]) {
    if (isDocumentObject(group)) Object.values(group).forEach(visitPath);
  }
  if (isDocumentObject(components.callbacks))
    Object.values(components.callbacks).forEach(visitCallback);
}
