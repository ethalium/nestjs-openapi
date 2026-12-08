import type { OpenAPIObject } from '@nestjs/swagger';
import { OPENAPI_VERSIONS, type OpenApiVersion } from '../openapi.constants.js';

export type OpenApiVersionFamily = '3.0' | '3.1' | '3.2';

const latestPatch = {
  '3.0': '3.0.4',
  '3.1': '3.1.2',
  '3.2': '3.2.1',
} satisfies Record<OpenApiVersionFamily, OpenApiVersion>;

export type OpenApiTargetVersion = OpenApiVersion | OpenApiVersionFamily;

/** @internal */
export function resolveOpenApiVersion(value: unknown, role: 'source' | 'target' = 'source'): { exact: OpenApiVersion; family: OpenApiVersionFamily; patch: number } {
  if (
    typeof value !== 'string' ||
    !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))?$/.test(value) ||
    value.trim() !== value ||
    (role === 'source' && value.split('.').length !== 3)
  ) {
    throw new Error(`Malformed OpenAPI ${role} version: ${typeof value === 'string' ? JSON.stringify(value) : typeof value}.`);
  }

  const exact = role === 'target' && Object.hasOwn(latestPatch, value) ? latestPatch[value as OpenApiVersionFamily] : value;
  if (!Object.hasOwn(OPENAPI_VERSIONS, exact)) {
    throw new Error(`Unsupported OpenAPI ${role} version: ${value}.`);
  }

  const [, minor, patch] = exact.split('.');
  return {
    exact: exact as OpenApiVersion,
    family: `3.${minor}` as OpenApiVersionFamily,
    patch: Number(patch),
  };
}

/** @internal */
export function parseOpenApiVersion(versionOrDocument: string | Pick<OpenAPIObject, 'openapi'>): { major: number; minor: number; patch: number; family: string } {
  const resolved = typeof versionOrDocument === 'string' ? resolveOpenApiVersion(versionOrDocument, 'target') : resolveOpenApiVersion(versionOrDocument?.openapi);
  return {
    major: 3,
    minor: Number(resolved.family.split('.')[1]),
    patch: typeof versionOrDocument === 'string' && versionOrDocument === resolved.family ? 0 : resolved.patch,
    family: `${resolved.family}.0`,
  };
}

/** @internal */
export function isOpenApiVersion(expectedVersion: string, document: OpenAPIObject): boolean {
  return (resolveOpenApiVersion(expectedVersion, 'target').family === resolveOpenApiVersion(document.openapi).family);
}

/** @internal */
export function isOpenApiOperationBuiltIn(operation: string, version?: string): boolean {
  const exact = version === undefined ? '3.2.0' : resolveOpenApiVersion(version, 'target').exact;
  return OPENAPI_VERSIONS[exact].allowedOperations.includes(
    operation.toLowerCase(),
  );
}

/** @internal Rejects family and patch downgrades. */
export function assertForwardVersion(source: ReturnType<typeof resolveOpenApiVersion>, destination: ReturnType<typeof resolveOpenApiVersion>): void {
  if (
    source.family > destination.family ||
    (source.family === destination.family && source.patch > destination.patch)
  ) {
    throw new Error(`Cannot convert OpenAPI ${source.exact} to ${destination.exact}: downgrade conversions are not supported.`);
  }
}
