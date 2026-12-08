import { DecoratorContext } from '../utils/decorator.utils.js';

export interface IOpenApiOriginMetadata extends Omit<DecoratorContext, 'data'> {
  id: number;
}