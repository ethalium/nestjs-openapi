import type { IOpenApiBodyOptions } from './body.interface.js';
import type { RequestMappingMetadata } from '@nestjs/common/decorators/http/request-mapping.decorator.js';
import type { IOpenApiRequestOptions } from './request.interface.js';
import type { IOpenApiDecoratorOptions, IOpenApiResponseOptions, IOpenApiResponseType } from './common.interface.js';
import type { ExternalDocumentationObject, SecurityRequirementObject, ServerObject } from '@nestjs/swagger';

export interface IOpenApiRouteOptions extends IOpenApiRequestOptions, Omit<RequestMappingMetadata, 'method'>, IOpenApiDecoratorOptions {

  /**
   * OpenAPI exclude
   * @invokes @ApiExcludeEndpoint
   */
  exclude?: boolean;

  /**
   * OpenAPI Summary
   * @invokes @ApiOperation
   */
  summary?: string;
  description?: string;
  operationId?: string;
  externalDocs?: ExternalDocumentationObject;
  deprecated?: boolean;
  security?: SecurityRequirementObject[];
  servers?: ServerObject[];

  /**
   * OpenAPI Response
   * @invokes @OABody
   */
  body?: IOpenApiBodyOptions;

  /**
   * OpenAPI Response
   * @invokes @OAOkResponse | @OACreatedResponse
   */
  response?: IOpenApiResponseType | IOpenApiResponseOptions;

}