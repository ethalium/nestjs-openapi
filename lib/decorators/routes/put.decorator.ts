import type { IOpenApiRouteLike } from '../../interfaces/common.interface.js';
import type { IOpenApiRouteOptions } from '../../interfaces/route.interface.js';
import { OARoute } from '../route.decorator.js';
import { RequestMethod } from '@nestjs/common';

export function OAPut(path: IOpenApiRouteLike, options?: Omit<IOpenApiRouteOptions, 'path'> | false): MethodDecorator;
export function OAPut(options?: IOpenApiRouteOptions): MethodDecorator;
export function OAPut(...args: any[]): MethodDecorator {
  return OARoute(RequestMethod.PUT, ...args);
}