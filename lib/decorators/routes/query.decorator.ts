import type { IOpenApiRouteLike } from '../../interfaces/common.interface.js';
import type { IOpenApiRouteOptions } from '../../interfaces/route.interface.js';
import { OARoute } from '../route.decorator.js';
import { RequestMethod } from '@nestjs/common';

export function OAQueryMethod(path: IOpenApiRouteLike, options?: Omit<IOpenApiRouteOptions, 'path'> | false): MethodDecorator;
export function OAQueryMethod(options?: IOpenApiRouteOptions): MethodDecorator;
export function OAQueryMethod(...args: any[]): MethodDecorator {
  return OARoute(RequestMethod.QUERY, ...args);
}