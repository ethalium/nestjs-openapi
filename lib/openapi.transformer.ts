import { isDocumentObject } from './converters/path-operations.js';
import { RequestMethod } from '@nestjs/common';
import { OpenAPIObject, OperationObject } from '@nestjs/swagger';
import {
  combineTransformers,
  IOpenApiTransformer,
  IOpenApiTransformerType,
} from './transformers/base.transformer.js';
import { IOpenApiOperationTransformContext } from './transformers/operation.transformer.js';
import { IOpenApiOperationExtensionTransformContext } from './transformers/operation-extension.transformer.js';
import {
  DECORATORS,
  EXTENSIONS,
  OPENAPI_VERSIONS,
  STORES,
} from './openapi.constants.js';
import { MoveUnsupportedOperationsToExtension } from './transformers/builtin/move-unsupported-operations-to-extension.js';
import { EnsureDescriptionIsNotEmpty } from './transformers/builtin/ensure-description-is-not-empty.js';

export class OpenApiTransformer {
  private readonly customTransformers!: IOpenApiTransformerType[];
  private readonly staticTransformers: IOpenApiTransformerType[] = [
    EnsureDescriptionIsNotEmpty,
  ];

  constructor(transformers: IOpenApiTransformer) {
    this.customTransformers = combineTransformers(transformers).sort(
      (a, b) =>
        (a.order ?? Number.POSITIVE_INFINITY) -
        (b.order ?? Number.POSITIVE_INFINITY),
    );
  }

  /**
   * Retrieves an array of OpenAPI transformers by merging static and custom transformers.
   *
   * @return {IOpenApiTransformerType[]} A flattened array containing both static and custom OpenAPI transformers.
   */
  private get transformers(): IOpenApiTransformerType[] {
    return [this.staticTransformers, this.customTransformers].flat();
  }

  /**
   * Transforms the given OpenAPI document by applying a series of transformations to the document, operations,
   * and operation extensions, as defined by the registered transformers.
   *
   * @param {OpenAPIObject} document - The OpenAPI document to be transformed.
   * @return {OpenAPIObject} - The transformed OpenAPI document.
   */
  transform(document: OpenAPIObject): OpenAPIObject {
    // transform document
    const documentTransformers = this.transformers.filter(
      (_) => _.kind === 'document',
    );
    for (const transformer of documentTransformers) {
      const transformed = transformer.transform?.(document);
      if (transformed) {
        document = transformed;
      }
    }

    // transform operations
    const operationTransformers = this.transformers
      .filter((transformer) => transformer.kind === 'operation')
      .filter(
        (transformer) => transformer !== MoveUnsupportedOperationsToExtension,
      );
    for (let context of this.getOperationContexts(document)) {
      for (const transformer of operationTransformers) {
        const transformed = transformer.transform?.(context);
        if (transformed) {
          const owner = context.isAdditionalOperation
            ? context.additionalOperations
            : context.pathObject;
          Object.defineProperty(owner, context.operation, {
            value: transformed,
            writable: true,
            enumerable: true,
            configurable: true,
          });
          context = { ...context, operationObject: transformed };
        }
      }
      MoveUnsupportedOperationsToExtension.transform?.(context);
    }

    // transform operation extensions
    const operationExtensionTransformers = this.transformers.filter(
      (_) => _.kind === 'operation-extension',
    );
    for (const context of this.getOperationContexts(document)) {
      const activeTransformers = operationExtensionTransformers.filter(
        (_) => _.extension in context.operationObject,
      );
      for (const transformer of activeTransformers) {
        const extensionContext: IOpenApiOperationExtensionTransformContext = {
          ...context,
          propertiesFromController: context.originClass
            ? DECORATORS.SWAGGER.EXTENSIONS.get(
                transformer.extension,
                context.originClass,
              )
            : undefined,
          propertiesFromMethod: context.originPropertyDescriptor
            ? DECORATORS.SWAGGER.EXTENSIONS.get(
                transformer.extension,
                context.originPropertyDescriptor.value,
              )
            : undefined,
          properties: context.operationObject[transformer.extension],
        };
        const transformed = transformer.transform?.(extensionContext);
        if (transformed) {
          context.operationObject[transformer.extension] = transformed;
        }
      }
      for (const extension of activeTransformers
        .filter((_) => _.consumeExtension === false)
        .map((_) => _.extension)) {
        if (extension in context.operationObject) {
          delete context.operationObject[extension];
        }
      }
    }

    // return document
    return this.finalizeDocument(document);
  }

  /**
   * Extracts and collects operation contexts from the given OpenAPI document.
   *
   * @param {OpenAPIObject} document - The OpenAPI document containing API definitions.
   * @return {IOpenApiOperationTransformContext[]} An array of operation transform contexts,
   * each representing metadata and associations for API operations defined in the document.
   */
  private getOperationContexts(
    document: OpenAPIObject,
  ): IOpenApiOperationTransformContext[] {
    // create array for final contexts
    const contexts: IOpenApiOperationTransformContext[] = [];

    // extract operations and additional operations
    for (const [path, pathObject] of Object.entries(document.paths || {})) {
      const operations: [
        string,
        OperationObject,
        Record<string, OperationObject> | undefined,
      ][] = [];
      for (const [operation, operationObject] of Object.entries(pathObject)) {
        if (
          operationObject &&
          typeof operationObject === 'object' &&
          !Array.isArray(operationObject) &&
          (OPENAPI_VERSIONS['3.2.0'].allowedOperations.includes(
            operation.toLowerCase(),
          ) ||
            Object.hasOwn(RequestMethod, operation.toUpperCase()) ||
            EXTENSIONS.ORIGIN_KIND('controller') in operationObject)
        ) {
          operations.push([
            operation,
            operationObject as OperationObject,
            undefined,
          ]);
        }
      }

      // Keep direct fields and operation maps distinct, even if they contain the same token.
      const extendedPath: typeof pathObject & {
        'x-oai-additionalOperations'?: Record<string, OperationObject>;
        additionalOperations?: Record<string, OperationObject>;
      } = pathObject;
      for (const map of [
        extendedPath['x-oai-additionalOperations'],
        extendedPath.additionalOperations,
      ]) {
        if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
        for (const [operation, operationObject] of Object.entries(map)) {
          if (
            operationObject &&
            typeof operationObject === 'object' &&
            !Array.isArray(operationObject)
          ) {
            operations.push([operation, operationObject, map]);
          }
        }
      }

      operations.forEach(([operation, operationObject, operationMap]) => {
        const operationData: unknown = operationObject;
        const origin = (kind: 'controller' | 'route') => {
          if (!isDocumentObject(operationData)) return undefined;
          const id = operationData[EXTENSIONS.ORIGIN_KIND(kind)];
          return typeof id === 'number' ? STORES.ORIGINS.get(id) : undefined;
        };
        const originClass = origin('controller')?.classType ?? null;
        const originPropertyDescriptor =
          origin('route')?.propertyDescriptor ?? null;
        contexts.push({
          document: document,
          path: path,
          pathObject: pathObject,
          operation: operation,
          operationObject: operationObject,
          isAdditionalOperation: operationMap !== undefined,
          additionalOperations:
            operationMap ??
            extendedPath['x-oai-additionalOperations'] ??
            extendedPath.additionalOperations ??
            {},
          originClass: originClass,
          originPropertyDescriptor: originPropertyDescriptor,
        });
      });
    }

    // return found contexts
    return contexts;
  }

  /**
   * Finalizes the given OpenAPI document by applying necessary transformations.
   * This method modifies the document by removing specific origin kinds.
   *
   * @param {OpenAPIObject} document - The OpenAPI document to be finalized.
   * @return {OpenAPIObject} The finalized OpenAPI document after modifications.
   */
  private finalizeDocument(document: OpenAPIObject): OpenAPIObject {
    this.removeOriginKinds(document);
    return document;
  }

  /** Removes internal generator metadata before returning the document. */
  private removeOriginKinds(value: unknown): void {
    if (Array.isArray(value)) {
      value.forEach((item: unknown) => this.removeOriginKinds(item));
    } else if (isDocumentObject(value)) {
      for (const [key, child] of Object.entries(value)) {
        if (key.startsWith(EXTENSIONS.ORIGIN_KIND())) {
          delete value[key];
        } else {
          this.removeOriginKinds(child);
        }
      }
    }
  }
}
