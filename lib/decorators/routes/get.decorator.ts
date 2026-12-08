import type { IOpenApiRouteLike } from '../../interfaces/common.interface.js';
import type { IOpenApiRouteOptions } from '../../interfaces/route.interface.js';
import { OARoute } from '../route.decorator.js';
import { RequestMethod } from '@nestjs/common';

export function OAGet(path: IOpenApiRouteLike, options?: Omit<IOpenApiRouteOptions, 'path'> | false): MethodDecorator;
export function OAGet(options?: IOpenApiRouteOptions): MethodDecorator;
export function OAGet(...args: any[]): MethodDecorator {
  return OARoute(RequestMethod.GET, ...args);
}