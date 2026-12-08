import type { OpenApiDocument } from '../interfaces/document.interface.js';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { OpenApiVersion } from '../openapi.constants.js';
import {
  assertForwardVersion,
  resolveOpenApiVersion,
} from '../utils/version.utils.js';

import { walkConversion } from './walk-document.js';

/** Converts a 3.1 document to 3.2, preserving the historical 3.2.0 default. */
export function convertOpenApi31To32(
  document: OpenAPIObject,
  target?: OpenApiVersion,
): OpenApiDocument {
  const source = resolveOpenApiVersion(document.openapi);
  const destination = resolveOpenApiVersion(target ?? '3.2.0', 'target');
  if (target !== undefined || source.family !== destination.family) {
    assertForwardVersion(source, destination);
  }
  if (
    destination.family !== '3.2' ||
    (source.family !== '3.1' && source.family !== '3.2')
  ) {
    throw new Error(
      `Cannot upgrade OpenAPI ${source.exact} to ${destination.exact} with the 3.1 to 3.2 converter.`,
    );
  }
  if (source.family === '3.2') {
    return target === undefined || source.exact === destination.exact
      ? document
      : { ...structuredClone(document), openapi: destination.exact };
  }

  const upgraded = JSON.parse(JSON.stringify(document)) as OpenAPIObject;
  walkConversion(upgraded, { source: source.exact, target: destination.exact });
  upgraded.openapi = destination.exact;
  return upgraded;
}
