import { createDecorator } from '../utils/decorator.utils.js';
import type { IOpenApiType } from '../interfaces/common.interface.js';
import { extractAndResolveClassRef, extractObject } from '../utils/type.utils.js';
import { ApiBody } from '@nestjs/swagger';
import type { IOpenApiBodyOptions } from '../interfaces/body.interface.js';

export function OABody(options: IOpenApiBodyOptions) : ClassDecorator & MethodDecorator;
export function OABody(type: IOpenApiType, options?: Omit<IOpenApiBodyOptions, 'type'>) : ClassDecorator & MethodDecorator;
export function OABody(...args: any[]): ClassDecorator & MethodDecorator {
  return createDecorator<any[], IOpenApiBodyOptions>({
    transform: (opts) => Object.assign(
      { type: extractAndResolveClassRef(opts.data) },
      extractObject(opts.data) || {}
    ),
    decorators: (opts, store) => {
      store.push(ApiBody(opts.data as any));
    },
  })(args) as ClassDecorator & MethodDecorator;
}