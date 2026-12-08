import type { IOpenApiRouteLike } from '../../interfaces/common.interface.js';
import type { IOpenApiRouteOptions } from '../../interfaces/route.interface.js';
import { OARoute } from '../route.decorator.js';
import { RequestMethod } from '@nestjs/common';

export function OADelete(path: IOpenApiRouteLike, options?: Omit<IOpenApiRouteOptions, 'path'> | false): MethodDecorator;
export function OADelete(options?: IOpenApiRouteOptions): MethodDecorator;
export function OADelete(...args: any[]): MethodDecorator {
  return OARoute(RequestMethod.DELETE, ...args);
}