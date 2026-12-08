import type { IOpenApiDocumentBuilder } from './utils/document-builder.utils.js';
import { OpenApiDocumentBuilder } from './utils/document-builder.utils.js';
import type { INestApplication } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import type {
  IOpenApiDocumentOptions,
  OpenApiDocument,
} from './interfaces/document.interface.js';
import { OpenApiBuilder } from './openapi.builder.js';
import { OpenApiTransformer } from './openapi.transformer.js';
import { OpenApiScanner } from './openapi.scanner.js';
import { OpenApiConverter } from './openapi.converter.js';
import { walkConversion } from './converters/walk-document.js';
import {
  assertForwardVersion,
  resolveOpenApiVersion,
} from './utils/version.utils.js';

@Module({})
export class OpenApiModule {
  /**
   * Creates and returns a new instance of OpenApiDocumentBuilder.
   *
   * @param {IOpenApiDocumentBuilder} [options] - Optional configuration for the OpenApiDocumentBuilder instance.
   * @return {OpenApiDocumentBuilder} A new instance of OpenApiDocumentBuilder.
   */
  static createDocumentBuilder(
    options?: IOpenApiDocumentBuilder,
  ): OpenApiDocumentBuilder {
    return new OpenApiDocumentBuilder(options);
  }

  /**
   * Creates an OpenAPI document using the provided application, configuration, and options.
   *
   * @param {INestApplication} app - The NestJS application instance used to generate the OpenAPI document.
   * @param {Omit<OpenApiDocument, 'paths'>} config - The base configuration for the OpenAPI document, excluding paths.
   * @param {IOpenApiDocumentOptions} [options] - Optional configurations for generating and transforming the OpenAPI document.
   * @return {OpenApiDocument} The generated and transformed OpenAPI document object.
   */
  static createDocument(
    app: INestApplication,
    config: Omit<OpenApiDocument, 'paths'>,
    options?: IOpenApiDocumentOptions,
  ): OpenApiDocument {
    // build options
    const documentOptions: IOpenApiDocumentOptions = Object.assign({}, options, {
        autoTagControllers: options?.autoTagControllers ?? false, // we want to disable autotagging by default.
    });

    // create scanner
    const scanner = new OpenApiScanner(app);

    // create builder
    const builder = new OpenApiBuilder(scanner, config, documentOptions);

    // create transformer
    const transformer = new OpenApiTransformer(
      documentOptions?.transformers || [],
    );

    const requestedTarget = documentOptions.convertTo;
    const target = requestedTarget === undefined ? undefined : resolveOpenApiVersion(requestedTarget, 'target');
    const swaggerConfig = builder.build();
    const source = target ? resolveOpenApiVersion(swaggerConfig.openapi ?? '3.0.0') : undefined;
    if (source && target) assertForwardVersion(source, target);

    // Swagger versions that prune methods below 3.2 must generate at the requested version.
    const nativeTarget =
      target?.family === '3.2' &&
      source?.family !== '3.2' &&
      ('normalizeNonStandardOperations' in SwaggerModule ||
        'stripQueryOperations' in SwaggerModule)
        ? target.exact
        : undefined;
    let document = SwaggerModule.createDocument(
      app,
      nativeTarget
        ? { ...swaggerConfig, openapi: nativeTarget }
        : swaggerConfig,
      documentOptions,
    );

    document = transformer.transform(document);

    if (nativeTarget && document.openapi === nativeTarget) {
      // Normalize any operations supplied by document transformers and check for collisions.
      walkConversion(document, { source: nativeTarget, target: nativeTarget });
    } else if (target) {
      document = new OpenApiConverter().convert(
        target.exact,
        document,
        documentOptions.conversionOptions,
      );
    }

    // return document
    return document;
  }
}
