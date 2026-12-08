import { createPropertyDecorator } from '../utils/decorator.utils.js';
import type { IOpenApiPropertyOptions } from '../interfaces/property.interface.js';
import { extractObject, extractString } from '../utils/type.utils.js';
import { ApiProperty } from '@nestjs/swagger';
import { Exclude, Expose } from 'class-transformer';
import { STORES } from '../openapi.constants.js';
import { OAOrigin } from './origin.decorator.js';

export function OAProperty(options?: IOpenApiPropertyOptions): PropertyDecorator {
  return OACreateProperty({
    args: [options]
  });
}

export function OAPropertyOptional(options?: Omit<IOpenApiPropertyOptions, 'required'>): PropertyDecorator {
  return OACreateProperty({
    args: [options],
    options: {
      required: false,
    }
  });
}

/** @internal */
export function OACreateProperty(data: {
  args: any[];
  options?: IOpenApiPropertyOptions;
  tap?: (options: IOpenApiPropertyOptions, decorators: PropertyDecorator[]) => void;
}): PropertyDecorator {
  return createPropertyDecorator<any[], IOpenApiPropertyOptions>({
    transform: (ctx) => {
      const options = Object.assign(data.options || {}, extractObject<IOpenApiPropertyOptions>(ctx.data) || {});
      options.description = options.description || extractString(ctx.data) || undefined;
      return options;
    },
    decorators: (ctx, store) => {

      // call the tap method
      data.tap?.(ctx.data, store as any[]);

      // WORKAROUND: Swagger only accepts a function if the function has a name. Anonymous functions are not supported.
      if(ctx.data.type && typeof ctx.data.type === 'function' && !ctx.data.type.name) {
        const originalType = ctx.data.type;
        ctx.data.type = function type() {
          return (originalType as any)();
        };
      }

      // add @OAOrigin decorator
      store.push(OAOrigin('property'));

      // add expose/exclude decorator
      store.push((ctx.data.expose ?? true) ? Expose() : Exclude());

      // add ApiProperty decorator
      store.push(ApiProperty(ctx.data));

    },
    onApply: (ctx) => {
      !STORES.MODELS.includes(ctx.classType) && STORES.MODELS.push(ctx.classType);
    }
  })(data.args);
}