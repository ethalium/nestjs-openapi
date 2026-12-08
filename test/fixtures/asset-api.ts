import type { OpenAPIObject } from '@nestjs/swagger';

export function api(
  openapi = '3.0.4',
  fields: Record<string, unknown> = {},
): OpenAPIObject {
  return {
    openapi,
    info: { title: 'Asset service', version: '1.0.0' },
    paths: {},
    ...fields,
  };
}

export function operation(
  operationId: string,
  fields: Record<string, unknown> = {},
) {
  return {
    operationId,
    responses: { '200': { description: 'Success' } },
    ...fields,
  };
}

export const operationsExtension = 'x-oai-additionalOperations';
export const expression = '{$request.body#/callbackUrl}';
export const vendorData = {
  nullable: true,
  type: 'string',
  example: false,
  $ref: '#/untouched',
};

const query = operation('searchAssets', {
  summary: 'Search assets',
  description: 'Search using a structured filter.',
  tags: ['Assets'],
  deprecated: false,
  'x-search': vendorData,
  security: [{ bearerAuth: [] }],
  servers: [{ url: 'https://example.test' }],
  parameters: [
    { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 0 } },
  ],
  requestBody: {
    required: true,
    content: {
      'application/json': { schema: { $ref: '#/components/schemas/Filter' } },
    },
  },
  callbacks: {
    progress: {
      [expression]: { post: operation('searchProgress') },
    },
  },
});

export const assetApi = api('3.0.4', {
  tags: [{ name: 'Assets' }],
  'x-config': vendorData,
  paths: {
    '/assets': {
      get: operation('listAssets', {
        responses: {
          '200': {
            description: 'Assets',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/Asset' },
                },
              },
            },
          },
        },
      }),
      trace: operation('traceAssets'),
      [operationsExtension]: {
        QUERY: query,
        PROPFIND: operation('findAssetProperties', {
          callbacks: {
            result: {
              [expression]: {
                [operationsExtension]: {
                  QUERY: operation('queryProgress', {
                    callbacks: {
                      done: {
                        '{$request.body#/nextUrl}': {
                          [operationsExtension]: {
                            PURGE: operation('clearProgress'),
                          },
                        },
                      },
                    },
                  }),
                },
              },
            },
          },
        }),
        PURGE: operation('purgeAssets'),
        CONNECT: operation('connectAssets'),
        MixedCase: operation('customMethod'),
        mixedcase: operation('otherCustomMethod'),
      },
    },
    '/assets/file': {
      post: operation('uploadAsset', {
        requestBody: {
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  file: { type: 'string', format: 'binary' },
                  attachments: {
                    type: 'array',
                    items: { type: 'string', format: 'binary' },
                  },
                  reference: { $ref: '#/components/schemas/File' },
                },
              },
              encoding: {
                file: {
                  contentType: 'image/png',
                  headers: {
                    'X-File': { schema: { type: 'string', nullable: true } },
                  },
                },
              },
            },
            'application/octet-stream': {
              schema: { type: 'string', format: 'binary' },
            },
          },
          required: true,
        },
        responses: {
          '200': {
            description: 'Stored file',
            content: {
              'application/pdf': {
                schema: {
                  type: 'string',
                  format: 'binary',
                  description: 'PDF file',
                },
              },
              'application/vnd.asset': {
                schema: { type: 'string', format: 'binary', maxLength: 10 },
              },
            },
          },
        },
      }),
    },
  },
  'x-webhooks': {
    assetCreated: {
      [operationsExtension]: {
        QUERY: operation('assetCreated'),
        PURGE: operation('cancelAssetCreated'),
      },
    },
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } },
    schemas: {
      File: { type: 'string', format: 'binary' },
      Asset: {
        type: 'object',
        properties: {
          name: { type: 'string', nullable: true, example: null },
          bytes: { type: 'string', format: 'byte' },
          parent: { $ref: '#/components/schemas/Asset' },
          owner: { $ref: './people.yaml#/components/schemas/Person' },
        },
      },
      Filter: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            nullable: true,
            enum: ['active', 'inactive'],
          },
          threshold: { type: 'number', minimum: 0, exclusiveMinimum: true },
        },
      },
    },
  },
});
