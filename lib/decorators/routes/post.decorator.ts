import type { IOpenApiRouteLike } from '../../interfaces/common.interface.js';
import type { IOpenApiRouteOptions } from '../../interfaces/route.interface.js';
import { OARoute } from '../route.decorator.js';
import { RequestMethod } from '@nestjs/common';

export function OAPost(path: IOpenApiRouteLike, options?: Omit<IOpenApiRouteOptions, 'path'> | false): MethodDecorator;
export function OAPost(options?: IOpenApiRouteOptions): MethodDecorator;
export function OAPost(...args: any[]): MethodDecorator {
  return OARoute(RequestMethod.POST, ...args);
}