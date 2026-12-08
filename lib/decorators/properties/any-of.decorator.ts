import type { IOpenApiPropertyOptions } from '../../interfaces/property.interface.js';
import type { IOpenApiTypeRefSingle } from '../../interfaces/common.interface.js';
import type { AnyDecorator } from '../../utils/decorator.utils.js';
import { ApiExtraModels, SchemaObject } from '@nestjs/swagger';
import { OACreateProperty } from '../property.decorator.js';
import { createSchemaRefs } from '../../utils/schema.utils.js';

export type IOpenApiAnyOfPropertyOptions = Omit<IOpenApiPropertyOptions, 'type'|'oneOf'|'allOf'|'anyOf'>;

export function OAAnyOfProperty(anyOf: Array<IOpenApiTypeRefSingle|SchemaObject>, options?: IOpenApiAnyOfPropertyOptions) : PropertyDecorator;
export function OAAnyOfProperty(anyOf: Array<IOpenApiTypeRefSingle|SchemaObject>, description?: string, options?: Omit<IOpenApiAnyOfPropertyOptions, 'description'>) : PropertyDecorator;
export function OAAnyOfProperty(anyOf: Array<IOpenApiTypeRefSingle|SchemaObject>, ...args: any[]): PropertyDecorator {
  return OACreateProperty({
    args: args,
    tap: (options, decorators) => tap(anyOf, options, decorators),
  });
}

export function OAAnyOfPropertyOptional(anyOf: Array<IOpenApiTypeRefSingle|SchemaObject>, options?: Omit<IOpenApiAnyOfPropertyOptions, 'required'>) : PropertyDecorator;
export function OAAnyOfPropertyOptional(anyOf: Array<IOpenApiTypeRefSingle|SchemaObject>, description?: string, options?: Omit<IOpenApiAnyOfPropertyOptions, 'required'|'description'>) : PropertyDecorator;
export function OAAnyOfPropertyOptional(anyOf: Array<IOpenApiTypeRefSingle|SchemaObject>, ...args: any[]): PropertyDecorator {
  return OACreateProperty({
    args: args,
    tap: (options, decorators) => tap(anyOf, options, decorators),
    options: {
      required: false
    }
  });
}

function tap(anyOf: Array<IOpenApiTypeRefSingle|SchemaObject>, options: IOpenApiPropertyOptions, decorators: AnyDecorator[]): void {
  options.anyOf = createSchemaRefs(anyOf, {
    onClassRef: (ref) => decorators.push(ApiExtraModels(ref)),
  })
}