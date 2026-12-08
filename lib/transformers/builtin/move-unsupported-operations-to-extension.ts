import { RequestMethod } from '@nestjs/common';
import { createOperationTransformer } from '../operation.transformer.js';
import { resolveOpenApiVersion } from '../../utils/version.utils.js';
import { EXTENSIONS, OPENAPI_VERSIONS } from '../../openapi.constants.js';
import {
  assertHttpMethod,
  at,
  isDocumentObject,
} from '../../converters/path-operations.js';

export const MoveUnsupportedOperationsToExtension = createOperationTransformer({
  transform: (context) => {
    if (context.isAdditionalOperation) return;
    const version = resolveOpenApiVersion(context.document.openapi);
    const method = context.operation;
    const native = OPENAPI_VERSIONS[version.exact].allowedOperations;
    const normalized = method.toLowerCase();
    const path = at('/paths', context.path);
    const pathItem: unknown = context.pathObject;
    if (!isDocumentObject(pathItem)) return;

    if (native.includes(normalized)) {
      if (normalized !== method) {
        if (Object.hasOwn(pathItem, normalized)) {
          throw new Error(
            `Conflicting HTTP method ${method} at #${path} in OpenAPI ${version.exact}.`,
          );
        }
        pathItem[normalized] = context.operationObject;
        delete pathItem[method];
      }
      return;
    }

    // Nest's scanner emits lower-case fields for its known uppercase RequestMethod tokens.
    const uppercase = method.toUpperCase();
    const token =
      method === normalized && Object.hasOwn(RequestMethod, uppercase)
        ? uppercase
        : method;
    assertHttpMethod(token, at(path, method));
    const key =
      version.family === '3.2'
        ? 'additionalOperations'
        : EXTENSIONS.ADDITIONAL_OPERATIONS;
    for (const field of [
      EXTENSIONS.ADDITIONAL_OPERATIONS,
      'additionalOperations',
    ]) {
      const current = pathItem[field];
      if (current === undefined) continue;
      if (!isDocumentObject(current)) {
        throw new Error(
          `Expected an HTTP operation map at #${at(path, field)}.`,
        );
      }
      if (Object.hasOwn(current, token)) {
        throw new Error(
          `Conflicting HTTP method ${token} at #${path} in OpenAPI ${version.exact}.`,
        );
      }
    }
    const current = pathItem[key];
    if (isDocumentObject(current)) {
      Object.defineProperty(current, token, {
        value: context.operationObject,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    } else {
      pathItem[key] = { [token]: context.operationObject };
    }
    delete pathItem[method];
  },
});
