import { IOpenApiDocumentTransformer } from './document.transformer.js';
import { IOpenApiOperationTransformer } from './operation.transformer.js';
import { IOpenApiOperationExtensionTransformer } from './operation-extension.transformer.js';

export interface IOpenApiTransformerBase {
  readonly order?: number;
}

export type IOpenApiTransformer<T extends IOpenApiTransformerType = IOpenApiTransformerType> = T | IOpenApiTransformer<T>[];
export type IOpenApiTransformerType = IOpenApiDocumentTransformer|IOpenApiOperationTransformer|IOpenApiOperationExtensionTransformer;

export function combineTransformers<T extends IOpenApiTransformerType>(...transformers: IOpenApiTransformer<T>[]): T[] {
  // @ts-ignore
  return transformers.flat(Infinity);
}