import type { IOpenApiErrorOptions, IOpenApiErrorType } from '../../interfaces/common.interface.js';
import { OAError } from '../error.decorator.js';
import { HttpStatus } from '@nestjs/common';

export function OAPaymentRequired(options?: Omit<IOpenApiErrorOptions, 'status'>) : ClassDecorator & MethodDecorator;
export function OAPaymentRequired(description: string, options?: Omit<IOpenApiErrorOptions, 'status'|'description'>) : ClassDecorator & MethodDecorator;
export function OAPaymentRequired(error: IOpenApiErrorType, description?: string, options?: Omit<IOpenApiErrorOptions, 'status'|'type'|'description'>) : ClassDecorator & MethodDecorator;
export function OAPaymentRequired(...args: any[]) : ClassDecorator & MethodDecorator {
  return OAError(HttpStatus.PAYMENT_REQUIRED, ...args);
}