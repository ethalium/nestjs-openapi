import type { IOpenApiRequestOptions } from '../interfaces/request.interface.js';
import { createDecorator } from '../utils/decorator.utils.js';
import { ApiExcludeController, ApiExcludeEndpoint } from '@nestjs/swagger';
import { OAParams } from './param.decorator.js';
import { OATag } from './tag.decorator.js';
import { OATagGroup } from './tag-group.decorator.js';
import { OAHeaders } from './header.decorator.js';
import { OAQueries } from './query.decorator.js';
import { IOpenApiExtensionMetadata } from '../interfaces/extension.interface.js';
import { OAExtension } from './extension.decorator.js';

/** @internal */
export function OARequest(type: 'route'|'controller', options: IOpenApiRequestOptions): ClassDecorator & MethodDecorator {
  return createDecorator({
    decorators: (_, store) => {

      // add exclude @ApiExcludeController decorator if options.exclude is true and end function
      if(options.exclude){
        return store.push(type === 'route' ? ApiExcludeEndpoint() : ApiExcludeController());
      }

      // add tags
      if(options.tags){
        options.tags.map(tag => {
          store.push(OATag(tag as any));
        });
      }

      // add tag groups
      if(options.tagGroups){
        options.tagGroups.map(tagGroup => {
          store.push(OATagGroup(tagGroup as any));
        });
      }

      // add headers
      if(options.headers){
        store.push(OAHeaders(options.headers));
      }

      // add params
      if(options.params){
        store.push(OAParams(options.params));
      }

      // add queries
      if(options.query){
        store.push(OAQueries(options.query));
      }

      // add extensions
      if(options.extensions){
        const extensions: IOpenApiExtensionMetadata[] = (Array.isArray(options.extensions) ? options.extensions : Object.entries(options.extensions).map(([key, properties]) => ({ key, properties })))
        extensions.map(extension => {
          store.push(OAExtension(extension.key, extension.properties));
        });
      }

    }
  })() as any;
}