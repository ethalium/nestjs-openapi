import type { IOpenApiErrorOptions, IOpenApiErrorType } from '../../interfaces/common.interface.js';
import { HttpStatus } from '@nestjs/common';
import { OAError } from '../error.decorator.js';


export function OAForbidden(options?: Omit<IOpenApiErrorOptions, 'status'>) : ClassDecorator & MethodDecorator;
export function OAForbidden(description: string, options?: Omit<IOpenApiErrorOptions, 'status'|'description'>) : ClassDecorator & MethodDecorator;
export function OAForbidden(error: IOpenApiErrorType, description?: string, options?: Omit<IOpenApiErrorOptions, 'status'|'type'|'description'>) : ClassDecorator & MethodDecorator;
export function OAForbidden(...args: any[]) : ClassDecorator & MethodDecorator {
  return OAError(HttpStatus.FORBIDDEN, ...args);
}