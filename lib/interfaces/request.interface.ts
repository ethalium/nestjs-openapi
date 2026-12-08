import type { IOpenApiTagGroups, IOpenApiTags } from './common.interface.js';
import type { IOpenApiHeaderOptions } from './header.interface.js';
import type { IOpenApiQueryOptions } from './query.interface.js';
import type { IOpenApiParamOptions } from './param.interface.js';
import { IOpenApiExtensionMetadata } from './extension.interface.js';

export interface IOpenApiRequestOptions {

  /**
   * OpenAPI exclude
   * @invokes @ApiExcludeController | @ApiExcludeEndpoint
   */
  exclude?: boolean;

  /**
   * OpenAPI Tags / Groups
   * @invokes @OATag | @OATagGroup
   */
  tags?: IOpenApiTags;
  tagGroups?: IOpenApiTagGroups;

  /**
   * OpenAPI Headers
   * @invokes @OAHeaders
   */
  headers?: IOpenApiHeaderOptions;

  /**
   * OpenAPI Query
   * @invokes @OAQueries
   */
  query?: IOpenApiQueryOptions;

  /**
   * OpenAPI Query
   * @invokes @OAParams
   */
  params?: IOpenApiParamOptions;

  /**
   * OpenAPI extensions
   * @invokes @ApiExtension
   */
  extensions?: Record<string, any> | Array<IOpenApiExtensionMetadata>;

}
