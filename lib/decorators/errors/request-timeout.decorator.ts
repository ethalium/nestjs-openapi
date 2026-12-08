import type { IOpenApiErrorOptions, IOpenApiErrorType } from '../../interfaces/common.interface.js';
import { OAError } from '../error.decorator.js';
import { HttpStatus } from '@nestjs/common';

export function OARequestTimeout(options?: Omit<IOpenApiErrorOptions, 'status'>) : ClassDecorator & MethodDecorator;
export function OARequestTimeout(description: string, options?: Omit<IOpenApiErrorOptions, 'status'|'description'>) : ClassDecorator & MethodDecorator;
export function OARequestTimeout(error: IOpenApiErrorType, description?: string, options?: Omit<IOpenApiErrorOptions, 'status'|'type'|'description'>) : ClassDecorator & MethodDecorator;
export function OARequestTimeout(...args: any[]) : ClassDecorator & MethodDecorator {
  return OAError(HttpStatus.REQUEST_TIMEOUT, ...args);
}