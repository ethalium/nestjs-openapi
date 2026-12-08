import {
  MetadataAccessor,
  MetadataListAccessor,
  MetadataMapAccessor,
} from './utils/metadata.utils.js';
import type {
  IOpenApiTagGroupMetadata,
  IOpenApiTagMetadata,
} from './interfaces/common.interface.js';
import type {
  ApiOperationOptions,
  ApiPropertyOptions,
  ApiResponseOptions,
} from '@nestjs/swagger';
import { DECORATORS as SWAGGER_DECORATORS } from '@nestjs/swagger';
import type { Type } from '@nestjs/common';
import { IOpenApiOriginMetadata } from './interfaces/origin.interface.js';

const standardOperations = [
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'options',
  'head',
  'trace',
];
const openApi32Operations = [...standardOperations, 'query'];

/** Published stable versions and their native Path Item operations. */
export const OPENAPI_VERSIONS = {
  '3.0.0': { allowedOperations: [...standardOperations] },
  '3.0.1': { allowedOperations: [...standardOperations] },
  '3.0.2': { allowedOperations: [...standardOperations] },
  '3.0.3': { allowedOperations: [...standardOperations] },
  '3.0.4': { allowedOperations: [...standardOperations] },
  '3.1.0': { allowedOperations: [...standardOperations] },
  '3.1.1': { allowedOperations: [...standardOperations] },
  '3.1.2': { allowedOperations: [...standardOperations] },
  '3.2.0': { allowedOperations: [...openApi32Operations] },
  '3.2.1': { allowedOperations: [...openApi32Operations] },
};

/** The exact OpenAPI versions supported by the converter. */
export type OpenApiVersion = keyof typeof OPENAPI_VERSIONS;

/**
 * A collection of stores used for managing application data.
 *
 * @property {Map<number, IOpenApiOriginMetadata>} ORIGINS
 * A map where the keys represent numeric identifiers, and the values store metadata
 * associated with OpenAPI origins.
 */
export const STORES = {
  ORIGINS: new Map<number, IOpenApiOriginMetadata>(),
  MODELS: new Array<Type>(),
};

/**
 * A collection of pre-defined metadata accessor utilities and groups for handling
 * OpenAPI and Swagger-related decorators in the application. These utilities are
 * designed to manage metadata for OpenAPI/Swagger schema specifications.
 */
export const DECORATORS = {
  OPENAPI: {
    TAGS: MetadataListAccessor<IOpenApiTagMetadata>('openapi/tags', 'name'),
    TAG_GROUPS: MetadataAccessor<IOpenApiTagGroupMetadata>('openapi/tagGroups'),
  },
  SWAGGER: {
    TAGS: MetadataListAccessor<string>(SWAGGER_DECORATORS.API_TAGS),
    OPERATION: MetadataAccessor<ApiOperationOptions>(SWAGGER_DECORATORS.API_OPERATION),
    RESPONSES: MetadataMapAccessor<{ [key: string | number]: ApiResponseOptions; }>(SWAGGER_DECORATORS.API_RESPONSE),
    EXTRA_MODELS: MetadataListAccessor<Type>(SWAGGER_DECORATORS.API_EXTRA_MODELS),
    MODEL_PROPERTIES: MetadataAccessor<ApiPropertyOptions & Record<string, any>>(SWAGGER_DECORATORS.API_MODEL_PROPERTIES),
    MODEL_PROPERTIES_MAP: MetadataMapAccessor<ApiPropertyOptions & Record<string, any>>(SWAGGER_DECORATORS.API_MODEL_PROPERTIES),
    MODEL_PROPERTIES_ARRAY: MetadataListAccessor<`:${string}`>(SWAGGER_DECORATORS.API_MODEL_PROPERTIES_ARRAY,),
    EXTENSIONS: MetadataMapAccessor<Record<string, any>>(SWAGGER_DECORATORS.API_EXTENSION),
  },
};

/**
 * An object representing various custom OpenAPI extensions.
 */
export const EXTENSIONS = {
  ORIGIN: 'x-nestoa-origin',
  ORIGIN_KIND: (kind?: string) => [EXTENSIONS.ORIGIN, 'kind', kind].filter(Boolean).join(':'),
  ADDITIONAL_OPERATIONS: 'x-oai-additionalOperations',
};
