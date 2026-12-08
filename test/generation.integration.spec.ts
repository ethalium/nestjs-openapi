import {
  afterAll,
  beforeAll,
  describe,
  expect,
  jest,
  test,
} from '@jest/globals';
import {
  Controller,
  Get,
  QueryMethod,
  RequestMethod,
  type INestApplication,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCallbacks,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiProperty,
  SwaggerModule,
} from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import {
  createDocumentTransformer,
  createOperationTransformer,
  OAController,
  OAQueryMethod,
  OARoute,
  OpenApiModule,
} from '../lib/index.js';
import {
  expression,
  operation,
  operationsExtension,
} from './fixtures/asset-api.js';
import { expectValid } from './validation.js';

class FilterDto {
  @ApiProperty({
    type: String,
    nullable: true,
    enum: ['active', 'inactive'],
    example: 'active',
  })
  state!: string | null;
}

class SearchDto {
  @ApiProperty({ type: [FilterDto] })
  filters!: FilterDto[];
}

@OAController('assets')
class AssetController {
  @Get()
  @ApiOkResponse({ type: [SearchDto] })
  list() {}

  @OAQueryMethod({
    operationId: 'searchAssets',
    body: SearchDto,
    response: SearchDto,
  })
  @ApiCallbacks({
    name: 'result',
    callbackUrl: expression,
    method: 'post',
    requestBody: { type: SearchDto },
    expectedResponse: { status: 200, description: 'Accepted callback' },
  })
  search() {}

  @OARoute(RequestMethod.PROPFIND, {
    operationId: 'findProperties',
    response: SearchDto,
  })
  findProperties() {}

  @OARoute(RequestMethod.POST, '/upload')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    schema: { type: 'string', format: 'binary' },
    description: 'Stored PDF',
  })
  upload() {}
}

@Controller('plain')
class PlainController {
  @QueryMethod()
  @ApiOperation({ operationId: 'plainQuery' })
  @ApiBody({ schema: { type: 'string', nullable: true, enum: ['active'] } })
  @ApiOkResponse({ type: SearchDto })
  query() {}
}

describe('NestJS document generation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AssetController, PlainController],
    }).compile();
    app = moduleRef.createNestApplication();
  });

  afterAll(async () => {
    await app?.close();
  });

  const builder = () =>
    OpenApiModule.createDocumentBuilder({ title: 'Assets', version: '1.0.0' });

  const filtersExtraMethods = 'normalizeNonStandardOperations' in SwaggerModule;
  const filtersQuery =
    filtersExtraMethods || 'stripQueryOperations' in SwaggerModule;

  test.each(['3.0.4', '3.1.1', '3.2.0', '3.2.1'] as const)(
    'generates and validates an OpenAPI %s document',
    (convertTo) => {
      const document = OpenApiModule.createDocument(app, builder().build(), {
        convertTo,
      });
      const nativeQuery = convertTo.startsWith('3.2');
      const map = nativeQuery ? 'additionalOperations' : operationsExtension;
      const queryPath = nativeQuery
        ? ['query']
        : [operationsExtension, 'QUERY'];
      const assets = document.paths['/assets'];

      expect(document.openapi).toBe(convertTo);
      expect(assets.get).toHaveProperty('responses.200');
      expect(document).toHaveProperty(
        'components.schemas.SearchDto.properties.filters.items',
        { $ref: '#/components/schemas/FilterDto' },
      );

      if (nativeQuery || !filtersQuery) {
        expect(assets).toHaveProperty(
          [...queryPath, 'operationId'],
          'searchAssets',
        );
        expect(assets).toHaveProperty(
          [
            ...queryPath,
            'requestBody',
            'content',
            'application/json',
            'schema',
          ],
          { $ref: '#/components/schemas/SearchDto' },
        );
        expect(assets).toHaveProperty(
          [
            ...queryPath,
            'callbacks',
            'result',
            expression,
            'post',
            'requestBody',
            'content',
            'application/json',
            'schema',
          ],
          { $ref: '#/components/schemas/SearchDto' },
        );
        expect(document.paths['/plain']).toHaveProperty(
          [...queryPath, 'operationId'],
          'plainQuery',
        );
      } else {
        expect(assets).not.toHaveProperty(queryPath);
        expect(document.paths).not.toHaveProperty(['/plain']);
      }

      if (nativeQuery || !filtersExtraMethods) {
        expect(assets).toHaveProperty(
          [map, 'PROPFIND', 'operationId'],
          'findProperties',
        );
      } else {
        expect(assets).not.toHaveProperty([map, 'PROPFIND']);
      }

      const schema = document.components?.schemas?.FilterDto;
      if (convertTo === '3.0.4') {
        expect(schema).toHaveProperty(
          'properties.state',
          expect.objectContaining({
            type: 'string',
            nullable: true,
            enum: ['active', 'inactive'],
          }),
        );
      } else if (nativeQuery && filtersQuery) {
        const upstream = SwaggerModule.createDocument(
          app,
          builder().setOpenAPIVersion(convertTo).build(),
          { autoTagControllers: false },
        );
        expect(schema).toEqual(upstream.components?.schemas?.FilterDto);
        const upload = document.paths['/assets/upload'].post;
        const upstreamUpload = upstream.paths['/assets/upload'].post;
        expect(upload?.requestBody).toEqual(upstreamUpload?.requestBody);
        expect(upload?.responses).toEqual(upstreamUpload?.responses);
      } else {
        expect(schema).toHaveProperty('properties.state', {
          type: ['string', 'null'],
          enum: ['active', 'inactive'],
          examples: ['active'],
        });
        expect(document.paths['/assets/upload']).toHaveProperty(
          [
            'post',
            'requestBody',
            'content',
            'multipart/form-data',
            'schema',
            'properties',
            'file',
          ],
          { contentMediaType: 'application/octet-stream' },
        );
        expect(document.paths['/assets/upload']).toHaveProperty(
          ['post', 'responses', '200', 'content', 'application/pdf', 'schema'],
          {},
        );
      }
      expectValid(document);
    },
  );

  test('passes the requested 3.2 version to Swagger when it filters QUERY from earlier versions', () => {
    const createDocument = jest.spyOn(SwaggerModule, 'createDocument');
    try {
      const config = builder().build();
      const document = OpenApiModule.createDocument(app, config, {
        convertTo: '3.2',
      });
      expect(createDocument).toHaveBeenCalledTimes(1);
      expect(createDocument).toHaveBeenCalledWith(
        app,
        expect.objectContaining({ openapi: filtersQuery ? '3.2.1' : '3.0.0' }),
        expect.any(Object),
      );
      expect(config.openapi).toBe('3.0.0');
      expect(document.openapi).toBe('3.2.1');
      expect(document.paths['/plain'].query?.operationId).toBe('plainQuery');
    } finally {
      createDocument.mockRestore();
    }
  });

  test('rejects a downgrade from an explicitly configured 3.2 patch', () => {
    const config = builder().setOpenAPIVersion('3.2.1').build();
    expect(() =>
      OpenApiModule.createDocument(app, config, { convertTo: '3.2.0' }),
    ).toThrow(/downgrade conversions are not supported/);
  });

  test('retains a custom operation transformer replacement after moving generated QUERY', () => {
    const document = OpenApiModule.createDocument(app, builder().build(), {
      convertTo: '3.2',
      transformers: [
        createOperationTransformer({
          transform: (context) =>
            context.operationObject.operationId === 'searchAssets'
              ? {
                  ...context.operationObject,
                  summary: 'Updated by transformer',
                }
              : undefined,
        }),
      ],
    });
    expect(document.paths['/assets']).toHaveProperty(
      'query.summary',
      'Updated by transformer',
    );
    expect(document.paths['/assets']).not.toHaveProperty(operationsExtension);
    expectValid(document);
  });

  test('reports a generated custom operation collision without overwriting it', () => {
    expect(() =>
      OpenApiModule.createDocument(app, builder().build(), {
        convertTo: '3.2.1',
        transformers: [
          createDocumentTransformer({
            transform: (doc) => {
              Object.assign(doc.paths['/assets'], {
                [operationsExtension]: { QUERY: operation('existing') },
              });
              return doc;
            },
          }),
        ],
      }),
    ).toThrow(/conflicting HTTP method QUERY at #\/paths\/~1assets/i);
  });
});
