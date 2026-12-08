import {
  EXTENSIONS,
  OPENAPI_VERSIONS,
  type OpenApiVersion,
} from '../openapi.constants.js';

/** A dynamic object from the OpenAPI document, narrowed before each use. */
/** @internal */
export type DocumentObject = Record<string, unknown>;

/** Checks JSON object shape without depending on the value of its constructor key. */
/** @internal */
export function isDocumentObject(value: unknown): value is DocumentObject {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Appends a key to a JSON Pointer. */
/** @internal */
export function at(pointer: string, key: string | number): string {
  return `${pointer}/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

/** HTTP method names are case-sensitive RFC 9110 tokens. */
/** @internal */
export function assertHttpMethod(method: string, location: string): void {
  if (!method || /[^!#$%&'*+.^_\x60|~0-9A-Za-z-]/.test(method)) {
    throw new Error(
      `Invalid HTTP method ${JSON.stringify(method)} at #${location}.`,
    );
  }
}

/** Rewrites only the operation fields of a Path Item and reports their new locations. */
/** @internal */
export function convertPathOperations(
  pathItem: DocumentObject,
  location: string,
  source: OpenApiVersion,
  target: OpenApiVersion,
  move: (from: string, to: string) => void,
): [string, DocumentObject][] {
  const extension = EXTENSIONS.ADDITIONAL_OPERATIONS;
  const additional = 'additionalOperations';
  const nativeMethods = OPENAPI_VERSIONS[target].allowedOperations;
  const nativeIn32 = OPENAPI_VERSIONS['3.2.0'].allowedOperations;
  const targetMap = nativeMethods.includes('query') ? additional : extension;
  const operations = new Map<string, DocumentObject>();
  const locations = new Map<string, string>();
  const extra: [string, DocumentObject][] = [];
  const native: [string, DocumentObject][] = [];

  function add(
    method: string,
    operation: unknown,
    from: string,
    legacyName: boolean,
  ): void {
    assertHttpMethod(method, from);
    const normalized = method.toLowerCase();
    const isNative =
      nativeMethods.includes(normalized) &&
      (legacyName || method === method.toUpperCase());
    const token = legacyName && normalized === 'query' ? 'QUERY' : method;
    const to = isNative
      ? at(location, normalized)
      : at(at(location, targetMap), token);
    if (!isDocumentObject(operation) || '$ref' in operation) {
      throw new Error(
        `Expected an Operation Object at #${from} when converting OpenAPI ${source} to ${target}.`,
      );
    }
    const existing = locations.get(to);
    if (existing !== undefined) {
      throw new Error(
        `Cannot convert OpenAPI ${source} to ${target}: conflicting HTTP method ${method} at #${location} (${existing} and ${from}).`,
      );
    }
    locations.set(to, from);
    operations.set(to, operation);
    if (isNative) native.push([normalized, operation]);
    else extra.push([token, operation]);
    move(from, to);
  }

  const nativeEntries = Object.entries(pathItem).filter(([key]) =>
    nativeIn32.includes(key.toLowerCase()),
  );
  for (const [key, operation] of nativeEntries) {
    add(key, operation, at(location, key), true);
  }
  for (const field of [extension, additional]) {
    if (!Object.hasOwn(pathItem, field)) continue;
    const map = pathItem[field];
    const mapLocation = at(location, field);
    if (!isDocumentObject(map)) {
      throw new Error(
        `Expected an HTTP operation map at #${mapLocation} when converting OpenAPI ${source} to ${target}.`,
      );
    }
    for (const [key, operation] of Object.entries(map)) {
      add(
        key,
        operation,
        at(mapLocation, key),
        field === extension || targetMap === extension,
      );
    }
  }

  for (const [key] of nativeEntries) delete pathItem[key];
  delete pathItem[extension];
  delete pathItem[additional];
  for (const [key, operation] of native) pathItem[key] = operation;
  // Object.fromEntries safely handles valid tokens such as "__proto__".
  if (extra.length) pathItem[targetMap] = Object.fromEntries(extra);
  return [...operations];
}
