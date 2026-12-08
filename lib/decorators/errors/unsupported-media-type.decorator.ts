import type { IOpenApiErrorOptions, IOpenApiErrorType } from '../../interfaces/common.interface.js';
import { OAError } from '../error.decorator.js';
import { HttpStatus } from '@nestjs/common';

export function OAUnsupportedMediaType(options?: Omit<IOpenApiErrorOptions, 'status'>) : ClassDecorator & MethodDecorator;
export function OAUnsupportedMediaType(description: string, options?: Omit<IOpenApiErrorOptions, 'status'|'description'>) : ClassDecorator & MethodDecorator;
export function OAUnsupportedMediaType(error: IOpenApiErrorType, description?: string, options?: Omit<IOpenApiErrorOptions, 'status'|'type'|'description'>) : ClassDecorator & MethodDecorator;
export function OAUnsupportedMediaType(...args: any[]) : ClassDecorator & MethodDecorator {
  return OAError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, ...args);
}