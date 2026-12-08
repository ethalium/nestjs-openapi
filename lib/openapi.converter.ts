import type { OpenApiDocument } from './interfaces/document.interface.js';
import type { OpenAPIObject } from '@nestjs/swagger';
import { convertOpenApi30To31 } from './converters/convert-30-to-31.js';
import { convertOpenApi31To32 } from './converters/convert-31-to-32.js';
import {
  assertForwardVersion,
  resolveOpenApiVersion,
  type OpenApiTargetVersion,
} from './utils/version.utils.js';

export interface OpenApiConversionDiagnostic {
  readonly code: 'typeless-nullable' | 'ambiguous-binary';
  readonly message: string;
  readonly path: string;
  readonly sourceVersion: string;
  readonly targetVersion: string;
}

export interface OpenApiConversionOptions {
  nullableMode?: 'strict' | 'compatibility';
  onDiagnostic?: (diagnostic: OpenApiConversionDiagnostic) => void;
}

export class OpenApiConverter {
  convert(target: OpenApiTargetVersion, document: OpenAPIObject, options?: OpenApiConversionOptions): OpenApiDocument {
    const source = resolveOpenApiVersion(document.openapi);
    const destination = resolveOpenApiVersion(target, 'target');

    if (source.exact === destination.exact) {
      return document;
    }

    assertForwardVersion(source, destination);

    if (source.family === destination.family) {
      return { ...structuredClone(document), openapi: destination.exact };
    }

    let upgraded = document;
    if (source.family === '3.0') {
      upgraded = convertOpenApi30To31(
        upgraded,
        destination.family === '3.1' ? destination.exact : '3.1.2',
        options,
      );
    }
    if (destination.family === '3.2') {
      upgraded = convertOpenApi31To32(upgraded, destination.exact);
    }
    return upgraded;
  }
}
