import { describe, expect, jest, test } from '@jest/globals';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { AnySchema } from 'ajv';
import {
  convertOpenApi30To31,
  convertOpenApi31To32,
  OpenApiConverter,
  OPENAPI_VERSIONS,
  type OpenApiTargetVersion,
} from '../lib/index.js';
import {
  isOpenApiVersion,
  parseOpenApiVersion,
} from '../lib/utils/version.utils.js';
import {
  api,
  assetApi,
  expression,
  operation,
  operationsExtension,
  vendorData,
} from './fixtures/asset-api.js';
import {
  expectUniqueOperationIds,
  expectValid,
  validateDocument,
} from './validation.js';

const converter = new OpenApiConverter();
const nativeMethods = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
];

function freeze(value: unknown): void {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
}

function schemaResult(schema: Record<string, unknown>, strict = false) {
  return converter.convert(
    '3.1.2',
    api('3.0.4', { components: { schemas: { Value: schema } } }),
    { nullableMode: strict ? 'strict' : 'compatibility' },
  ).components?.schemas?.Value;
}

describe('version selection', () => {
  test.each(Object.keys(OPENAPI_VERSIONS))(
    'recognizes the published version %s',
    (version) => {
      const source = api(version);
      expect(isOpenApiVersion(version.slice(0, 3), source)).toBe(true);
      expect(parseOpenApiVersion(source).patch).toBe(
        Number(version.split('.')[2]),
      );
      expect(converter.convert(version as OpenApiTargetVersion, source)).toBe(
        source,
      );
    },
  );

  test.each([
    ['3.0.0', '3.0', '3.0.4'],
    ['3.0.4', '3.1.0', '3.1.0'],
    ['3.0.4', '3.1', '3.1.2'],
    ['3.0.4', '3.2.0', '3.2.0'],
    ['3.0.4', '3.2', '3.2.1'],
    ['3.1.0', '3.1.1', '3.1.1'],
    ['3.1.2', '3.2.0', '3.2.0'],
    ['3.2.0', '3.2.1', '3.2.1'],
  ] as const)('converts %s to %s as %s', (source, target, exact) => {
    const input = api(source);
    const output = converter.convert(target, input);
    expect(output.openapi).toBe(exact);
    expect(output.info).not.toBe(input.info);
    expect(input.openapi).toBe(source);
  });

  test.each([
    ['3.0.4', '3.0.0'],
    ['3.1.2', '3.1.1'],
    ['3.2.1', '3.2.0'],
    ['3.2.0', '3.1.2'],
    ['3.2.0', '3.0.4'],
    ['3.1.0', '3.0'],
  ] as const)('rejects a downgrade from %s to %s', (source, target) => {
    expect(() => converter.convert(target, api(source))).toThrow(
      /downgrade conversions are not supported/,
    );
  });

  test.each([
    '',
    '3.1',
    '03.1.0',
    '3.1.00',
    ' 3.1.0',
    '3.1.0\n',
    '3.1.0-rc.1',
    '3.1.0+build',
    '3.2.2',
    '3.3.0',
    '2.0.0',
  ])('rejects invalid source %j', (version) =>
    expect(() => converter.convert('3.2', api(version))).toThrow(
      /OpenAPI source version/,
    ),
  );

  test.each(['3.2.2', '3.4', '3.2.0-rc.1', 'latest', ''])(
    'rejects invalid target %j',
    (target) => {
      expect(() =>
        converter.convert(target as OpenApiTargetVersion, api()),
      ).toThrow(/OpenAPI target version/);
    },
  );

  test('retains the defaults and same-family no-op of the public stage helpers', () => {
    expect(convertOpenApi30To31(api()).openapi).toBe('3.1.0');
    expect(convertOpenApi31To32(api('3.1.2')).openapi).toBe('3.2.0');
    const input = api('3.2.1');
    expect(convertOpenApi31To32(input)).toBe(input);
    expect(() => convertOpenApi31To32(input, '3.2.0')).toThrow(/downgrade/);
  });
});

describe('operations and webhooks', () => {
  test.each(nativeMethods)(
    'keeps %s native in every supported family',
    (method) => {
      const input = api('3.0.4', {
        paths: { '/assets': { [method]: operation(method) } },
      });
      for (const target of ['3.0.4', '3.1.2', '3.2.1'] as const) {
        expect(converter.convert(target, input).paths['/assets']).toEqual({
          [method]: operation(method),
        });
      }
    },
  );

  test('normalizes native fields and promotes legacy native methods', () => {
    const input = api('3.0.4', {
      paths: {
        '/assets': {
          pUt: operation('update'),
          [operationsExtension]: {
            GET: operation('list'),
            TRACE: operation('trace'),
          },
        },
      },
    });
    const output = converter.convert('3.1.2', input);
    expect(output.paths['/assets']).toEqual({
      put: operation('update'),
      get: operation('list'),
      trace: operation('trace'),
    });
    expectValid(output);
  });

  test.each(['3.1.2', '3.2.1'] as const)(
    'preserves the full QUERY operation through %s',
    (target) => {
      const output = converter.convert(target, assetApi);
      const legacy = assetApi.paths['/assets'] as {
        'x-oai-additionalOperations'?: { QUERY: unknown };
      };
      expect(output.paths['/assets']).toHaveProperty(
        target === '3.1.2' ? [operationsExtension, 'QUERY'] : ['query'],
        legacy[operationsExtension]?.QUERY,
      );
      expectValid(output);
    },
  );

  test('upgrades nested callback operations, native webhooks and component Path Items', () => {
    const converted = converter.convert('3.2.1', assetApi);
    const path = converted.paths['/assets'];
    expect(path).not.toHaveProperty(operationsExtension);
    expect(path).toHaveProperty(
      [
        'additionalOperations',
        'PROPFIND',
        'callbacks',
        'result',
        expression,
        'query',
        'callbacks',
        'done',
        '{$request.body#/nextUrl}',
        'additionalOperations',
        'PURGE',
        'operationId',
      ],
      'clearProgress',
    );
    expect(path).toHaveProperty(
      ['additionalOperations', 'CONNECT'],
      operation('connectAssets'),
    );
    expect(path).toHaveProperty(
      ['additionalOperations', 'PURGE'],
      operation('purgeAssets'),
    );
    expect(path).toHaveProperty(
      ['additionalOperations', 'MixedCase'],
      operation('customMethod'),
    );
    expect(path).toHaveProperty(
      ['additionalOperations', 'mixedcase'],
      operation('otherCustomMethod'),
    );
    expect(converted.webhooks?.assetCreated).toEqual({
      query: operation('assetCreated'),
      additionalOperations: { PURGE: operation('cancelAssetCreated') },
    });

    const input = api('3.1.2', {
      components: {
        pathItems: {
          Search: {
            [operationsExtension]: {
              QUERY: operation('componentQuery'),
              PURGE: operation('componentPurge'),
            },
          },
        },
        callbacks: {
          SearchDone: {
            [expression]: {
              [operationsExtension]: { QUERY: operation('callbackQuery') },
            },
          },
        },
      },
      webhooks: {
        ready: { [operationsExtension]: { QUERY: operation('webhookQuery') } },
      },
    });
    const output = converter.convert('3.2.0', input);
    expect(output).toHaveProperty(
      'components.pathItems.Search.query.operationId',
      'componentQuery',
    );
    expect(output).toHaveProperty(
      'components.pathItems.Search.additionalOperations.PURGE.operationId',
      'componentPurge',
    );
    expect(output).toHaveProperty(
      [
        'components',
        'callbacks',
        'SearchDone',
        expression,
        'query',
        'operationId',
      ],
      'callbackQuery',
    );
    expect(output).toHaveProperty(
      'webhooks.ready.query.operationId',
      'webhookQuery',
    );
    expectValid(output);
  });

  test('combines existing additionalOperations with the extension using case-sensitive custom tokens', () => {
    const input = api('3.1.2', {
      paths: {
        '/assets': {
          [operationsExtension]: {
            PURGE: operation('purge'),
            ['__proto__']: operation('custom'),
          },
          additionalOperations: {
            QUERY: operation('query'),
            purge: operation('otherPurge'),
            get: operation('lowercaseGet'),
          },
        },
      },
    });
    const output = converter.convert('3.2.1', input);
    expect(output.paths['/assets']).toEqual({
      query: operation('query'),
      additionalOperations: {
        PURGE: operation('purge'),
        purge: operation('otherPurge'),
        get: operation('lowercaseGet'),
        ['__proto__']: operation('custom'),
      },
    });
    expectValid(output);
  });

  test('cleans up empty operation maps', () => {
    const input = api('3.1.2', {
      paths: {
        '/assets': {
          [operationsExtension]: {},
          additionalOperations: {},
          'x-owner': 'assets',
        },
      },
    });
    expect(converter.convert('3.2.1', input).paths['/assets']).toEqual({
      'x-owner': 'assets',
    });
    expect(
      converter.convert('3.1.2', { ...input, openapi: '3.0.4' }).paths[
        '/assets'
      ],
    ).toEqual({ 'x-owner': 'assets' });
  });

  test.each([
    [
      '3.0.4',
      '3.1.2',
      'GET',
      {
        get: operation('existing'),
        [operationsExtension]: { GET: operation('incoming') },
      },
    ],
    [
      '3.0.4',
      '3.1.2',
      'get',
      { GET: operation('existing'), get: operation('incoming') },
    ],
    [
      '3.1.2',
      '3.2.1',
      'QUERY',
      {
        query: operation('existing'),
        [operationsExtension]: { QUERY: operation('incoming') },
      },
    ],
    [
      '3.1.2',
      '3.2.1',
      'QUERY',
      {
        [operationsExtension]: { QuErY: operation('existing') },
        additionalOperations: { QUERY: operation('incoming') },
      },
    ],
    [
      '3.1.2',
      '3.2.1',
      'PURGE',
      {
        [operationsExtension]: { PURGE: operation('existing') },
        additionalOperations: { PURGE: operation('incoming') },
      },
    ],
  ] as const)(
    'rejects a collision from %s to %s for %s',
    (source, target, method, pathItem) => {
      const input = api(source, { paths: { '/assets': pathItem } });
      expect(() => converter.convert(target, input)).toThrow(
        `OpenAPI ${source} to ${target}: conflicting HTTP method ${method} at #/paths/~1assets`,
      );
      expect(input.paths['/assets']).toBe(pathItem);
    },
  );

  test.each([' GET ', 'A/B', 'a:b', 'méthode', 'GET\n', ''])(
    'rejects invalid HTTP tokens %j',
    (method) => {
      const input = api('3.1.2', {
        paths: {
          '/assets': {
            [operationsExtension]: { [method]: operation('invalid') },
          },
        },
      });
      expect(() => converter.convert('3.2.1', input)).toThrow(
        /Invalid HTTP method .*#\/paths\/~/,
      );
    },
  );

  test.each([false, [], { PURGE: true }, { PURGE: { $ref: '#/invalid' } }])(
    'rejects invalid operation maps or entries %j',
    (map) => {
      const input = api('3.1.2', {
        paths: { '/assets': { [operationsExtension]: map } },
      });
      expect(() => converter.convert('3.2.1', input)).toThrow(
        /Expected an? .* at #\/paths\/~/,
      );
    },
  );

  test('migrates only recognized webhook structures and rejects name collisions', () => {
    const webhook = { updated: { post: operation('updated') } };
    const source = api('3.0.4', {
      'x-webhooks': webhook,
      webhooks: { deleted: { post: operation('deleted') } },
    });
    expect(converter.convert('3.1.2', source)).toMatchObject({
      webhooks: { ...webhook, deleted: { post: operation('deleted') } },
    });
    const conflict = { ...source, webhooks: webhook };
    expect(() => converter.convert('3.2.1', conflict)).toThrow(
      /conflicting webhook at #\/webhooks\/updated/,
    );
    const opaque = { arbitrary: { nullable: true, description: 'opaque' } };
    const untouched = converter.convert(
      '3.1.2',
      api('3.0.4', { 'x-webhooks': opaque }),
    );
    expect(untouched).toHaveProperty('x-webhooks', opaque);
    expect(untouched.webhooks).toBeUndefined();
  });
});

describe('schema validation semantics', () => {
  test.each(['string', 'number', 'integer', 'boolean', 'object', 'array'])(
    'widens an explicit %s type',
    (type) => {
      expect(schemaResult({ type, nullable: true })).toEqual({
        type: [type, 'null'],
      });
    },
  );

  test.each([
    [{ allOf: [{ enum: ['active', 'inactive'] }] }, false],
    [{ anyOf: [{ enum: ['active'] }, { enum: ['inactive'] }] }, false],
    [{ oneOf: [{ enum: ['active'] }, { enum: ['inactive'] }] }, false],
    [{ not: { enum: [null] } }, false],
    [{ enum: ['active', 'inactive'] }, false],
    [{ enum: ['active', 'inactive', null] }, true],
  ] as const)(
    'keeps the assertions in %j when adding null',
    (assertions, acceptsNull) => {
      const schema = schemaResult({
        type: 'string',
        nullable: true,
        description: 'Status',
        readOnly: true,
        ...assertions,
      });
      expect(schema).toEqual({
        type: ['string', 'null'],
        description: 'Status',
        readOnly: true,
        ...assertions,
      });
      const validate = new Ajv2020({ strict: false }).compile(
        schema as AnySchema,
      );
      expect(validate(null)).toBe(acceptsNull);
      expect(validate('active')).toBe(true);
      expect(validate('inactive')).toBe(true);
      expect(validate(0)).toBe(false);
    },
  );

  test('preserves explicit annotations and assertions on nested nullable objects and arrays', () => {
    const schema = schemaResult({
      type: 'object',
      nullable: true,
      required: ['items'],
      readOnly: true,
      writeOnly: false,
      discriminator: { propertyName: 'kind' },
      default: { items: [] },
      format: 'custom',
      properties: {
        items: {
          type: 'array',
          nullable: false,
          items: { type: 'integer', nullable: true },
        },
      },
      additionalProperties: { type: 'string', nullable: true },
    });
    expect(schema).toEqual({
      type: ['object', 'null'],
      required: ['items'],
      readOnly: true,
      writeOnly: false,
      discriminator: { propertyName: 'kind' },
      default: { items: [] },
      format: 'custom',
      properties: {
        items: { type: 'array', items: { type: ['integer', 'null'] } },
      },
      additionalProperties: { type: ['string', 'null'] },
    });
  });

  test('supports strict interpretation and reports use of typeless nullable compatibility', () => {
    const allOf = [{ $ref: '#/components/schemas/Asset' }];
    const schema = { nullable: true, allOf, description: 'Nullable reference' };
    const onDiagnostic = jest.fn();
    const source = api('3.0.4', {
      components: { schemas: { Value: schema, Asset: { type: 'object' } } },
    });
    const result = converter.convert('3.1.2', source, { onDiagnostic });
    expect(result.components?.schemas?.Value).toEqual({
      description: schema.description,
      anyOf: [{ allOf }, { type: 'null' }],
    });
    expect(onDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'typeless-nullable',
        path: '#/components/schemas/Value',
        sourceVersion: '3.0.4',
        targetVersion: '3.1.2',
      }),
    );
    expect(schemaResult(schema, true)).toEqual({
      allOf,
      description: schema.description,
    });
    expect(schemaResult({ nullable: true, enum: ['active'] })).toEqual({
      enum: ['active'],
    });
    expect(schemaResult({ nullable: false, type: 'integer' })).toEqual({
      type: 'integer',
    });
  });

  test('converts exclusive bounds and retains inclusive bounds and existing numeric keywords', () => {
    const schema = schemaResult({
      type: 'number',
      minimum: -0.5,
      exclusiveMinimum: true,
      maximum: 0,
      exclusiveMaximum: false,
      allOf: [
        { maximum: -0.25, exclusiveMaximum: true },
        { exclusiveMinimum: -1 },
      ],
    });
    expect(schema).toEqual({
      type: 'number',
      exclusiveMinimum: -0.5,
      maximum: 0,
      allOf: [{ exclusiveMaximum: -0.25 }, { exclusiveMinimum: -1 }],
    });
    const validate = new Ajv2020({ strict: false }).compile(
      schema as AnySchema,
    );
    for (const [value, expected] of [
      [-0.5, false],
      [-0.49, true],
      [-0.25, false],
      [0, false],
    ] as const) {
      expect(validate(value)).toBe(expected);
    }
    expect(schemaResult({ minimum: 0, exclusiveMinimum: true })).toEqual({
      exclusiveMinimum: 0,
    });
  });

  test.each([
    { exclusiveMinimum: true },
    { maximum: '0', exclusiveMaximum: true },
    { exclusiveMinimum: 'no' },
    { minimum: Infinity, exclusiveMinimum: true },
  ])(
    'reports malformed numeric limits %j with their schema location',
    (schema) => {
      expect(() => schemaResult(schema)).toThrow(
        /#\/components\/schemas\/Value\/exclusive(Minimum|Maximum)/,
      );
    },
  );

  test.each([false, 0, '', null, {}, [], vendorData])(
    'migrates schema examples including %j',
    (example) => {
      expect(schemaResult({ examples: [1], example })).toEqual({
        examples: [1, example],
      });
    },
  );

  test('visits OpenAPI schema locations and nested JSON Schema keywords without traversing payloads', () => {
    const value = { type: 'string', nullable: true, example: vendorData };
    const expected = { type: ['string', 'null'], examples: [vendorData] };
    const header = { schema: value, example: vendorData };
    const parameter = { ...header, name: 'q', in: 'query' };
    const media = {
      schema: value,
      example: vendorData,
      'x-metadata': { schema: value },
    };
    const body = { content: { 'application/json': media } };
    const response = {
      description: 'Success',
      ...body,
      headers: { 'X-Result': header },
    };
    const path = {
      parameters: [parameter],
      post: operation('withBody', {
        requestBody: body,
        responses: { '200': response },
      }),
    };
    const source = api('3.0.4', {
      paths: { '/search': path, 'x-data': { post: { requestBody: body } } },
      components: {
        headers: { Header: header, Written: body },
        parameters: {
          Parameter: parameter,
          Encoded: { name: 'q', in: 'query', ...body },
        },
        requestBodies: { Body: body },
        responses: { Response: response },
        callbacks: { Callback: { [expression]: path, 'x-data': path } },
        pathItems: { Path: path },
        schemas: {
          Keywords: {
            additionalItems: value,
            propertyNames: value,
            contains: value,
            if: value,
            then: value,
            else: value,
            unevaluatedItems: value,
            unevaluatedProperties: value,
            prefixItems: [value, false],
            $defs: { Leaf: value },
            dependentSchemas: { Leaf: value },
            patternProperties: { '^x': value },
            'x-data': { schema: value },
            example: vendorData,
          },
        },
      },
    });
    const output = converter.convert('3.2.1', source);
    expect(output).toMatchObject({
      paths: {
        '/search': { parameters: [{ schema: expected, example: vendorData }] },
        'x-data': { post: { requestBody: body } },
      },
      components: {
        headers: {
          Header: { schema: expected, example: vendorData },
          Written: { content: { 'application/json': { schema: expected } } },
        },
        parameters: {
          Parameter: { schema: expected, example: vendorData },
          Encoded: { content: { 'application/json': { schema: expected } } },
        },
        requestBodies: {
          Body: {
            content: {
              'application/json': {
                schema: expected,
                example: vendorData,
                'x-metadata': { schema: value },
              },
            },
          },
        },
        responses: {
          Response: { headers: { 'X-Result': { schema: expected } } },
        },
        callbacks: {
          Callback: {
            [expression]: { parameters: [{ schema: expected }] },
            'x-data': path,
          },
        },
        pathItems: { Path: { parameters: [{ schema: expected }] } },
        schemas: {
          Keywords: {
            additionalItems: expected,
            propertyNames: expected,
            contains: expected,
            if: expected,
            then: expected,
            else: expected,
            unevaluatedItems: expected,
            unevaluatedProperties: expected,
            prefixItems: [expected, false],
            $defs: { Leaf: expected },
            dependentSchemas: { Leaf: expected },
            patternProperties: { '^x': expected },
            'x-data': { schema: value },
            examples: [vendorData],
          },
        },
      },
    });
  });
});

describe('binary and reference conversion', () => {
  test('migrates raw request, raw response, multipart arrays and base64 data contextually', () => {
    const output = converter.convert('3.2.1', assetApi);
    const file = output.paths['/assets/file'].post;
    expect(file).toMatchObject({
      requestBody: {
        content: {
          'application/octet-stream': { schema: {} },
          'multipart/form-data': {
            schema: {
              properties: {
                file: {},
                attachments: {
                  type: 'array',
                  items: { contentMediaType: 'application/octet-stream' },
                },
                reference: { $ref: '#/components/schemas/File' },
              },
            },
            encoding: {
              file: {
                contentType: 'image/png',
                headers: { 'X-File': { schema: { type: ['string', 'null'] } } },
              },
              reference: { contentType: 'application/octet-stream' },
            },
          },
        },
      },
      responses: {
        '200': {
          content: {
            'application/pdf': { schema: { description: 'PDF file' } },
            'application/vnd.asset': {
              schema: { type: 'string', format: 'binary', maxLength: 10 },
            },
          },
        },
      },
    });
    expect(file).toHaveProperty(
      ['requestBody', 'content', 'application/octet-stream', 'schema'],
      {},
    );
    expect(file).toHaveProperty(
      [
        'requestBody',
        'content',
        'multipart/form-data',
        'schema',
        'properties',
        'file',
      ],
      {},
    );
    expect(output).toHaveProperty('components.schemas.Asset.properties.bytes', {
      type: 'string',
      contentEncoding: 'base64',
    });
    expect(
      schemaResult({
        type: 'string',
        format: 'byte',
        contentMediaType: 'image/png',
      }),
    ).toEqual({
      type: 'string',
      contentEncoding: 'base64',
      contentMediaType: 'image/png',
    });
    expect(
      schemaResult({
        type: 'string',
        format: 'byte',
        contentEncoding: 'custom',
      }),
    ).toEqual({
      type: 'string',
      format: 'byte',
      contentEncoding: 'custom',
    });
    expectValid(output);
  });

  test('preserves reference strings and dialects and avoids activating ignored 3.0 siblings', () => {
    const url = 'https://example.test/other.yaml#/items/~1special~0key';
    const local = '#/components/schemas/Recursive';
    const external = { $ref: url, nullable: true, maxLength: 3 };
    const reference = {
      $ref: './responses.yaml#/Success',
      description: 'Ignored in 3.0',
    };
    const schema = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: url,
      minLength: 8,
    };
    const input = api('3.0.4', {
      components: {
        responses: { Ref: reference },
        schemas: {
          Alias: external,
          Explicit: schema,
          Recursive: { properties: { child: { $ref: local } } },
        },
      },
    });
    const output = converter.convert('3.2.1', input);
    expect(output.components).toMatchObject({
      responses: { Ref: { $ref: reference.$ref } },
      schemas: {
        Explicit: schema,
        Recursive: { properties: { child: { $ref: local } } },
      },
    });
    expect(output.components?.schemas?.Alias).toEqual({ $ref: url });
    expect(output.components?.responses?.Ref).toEqual({ $ref: reference.$ref });
    const modern = api('3.1.2', {
      jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema',
      components: {
        responses: { Ref: reference },
        schemas: { Modern: { $ref: url, minLength: 8 }, False: false },
      },
    });
    expect(converter.convert('3.2.1', modern)).toEqual({
      ...modern,
      openapi: '3.2.1',
    });
  });

  test('rewrites local pointers to moved operations and webhooks only in reference positions', () => {
    const oldRef = '#/x-webhooks/trigger/x-oai-additionalOperations/QUERY';
    const newRef = '#/webhooks/trigger/query';
    const input = api('3.0.4', {
      'x-webhooks': {
        trigger: { [operationsExtension]: { QUERY: operation('trigger') } },
      },
      'x-payload': { $ref: oldRef },
      paths: { '/alias': { $ref: '#/x-webhooks/trigger' } },
      components: {
        links: {
          Local: { operationRef: oldRef },
          Remote: { operationRef: './file.yaml' + oldRef },
        },
        schemas: { Data: { example: { $ref: oldRef } } },
      },
    });
    const output = converter.convert('3.2.1', input);
    expect(output).toMatchObject({
      paths: { '/alias': { $ref: '#/webhooks/trigger' } },
      components: {
        links: {
          Local: { operationRef: newRef },
          Remote: { operationRef: './file.yaml' + oldRef },
        },
        schemas: { Data: { examples: [{ $ref: oldRef }] } },
      },
      'x-payload': { $ref: oldRef },
    });
  });

  test('does not mutate a deeply frozen document and returns independent upgrades', () => {
    const input = structuredClone(assetApi);
    freeze(input);
    const result = converter.convert('3.2.1', input);
    const second = converter.convert('3.2.1', input);
    result.paths['/assets'].trace = operation('replacement');
    expect(input).toEqual(assetApi);
    expect(result.paths['/assets'].trace).not.toEqual(
      second.paths['/assets'].trace,
    );
    expect(result.components?.schemas?.Asset).not.toBe(
      input.components?.schemas?.Asset,
    );
    expect(result).toHaveProperty('x-config', vendorData);
  });
});

describe('official document schema validation', () => {
  test('checks duplicate operation identifiers separately from the official document schema', () => {
    const input = api('3.2.1', {
      paths: {
        '/assets': {
          get: operation('duplicate'),
          additionalOperations: { PURGE: operation('duplicate') },
        },
      },
    });
    expect(validateDocument(input)).toBe(true);
    expect(() => expectUniqueOperationIds(input)).toThrow(
      'Duplicate operationId: duplicate',
    );
  });

  test.each(['3.0.4', '3.1.2', '3.2.1'] as const)(
    'validates the complete fixture as %s',
    (target) => {
      expectValid(converter.convert(target, assetApi));
    },
  );

  test.each([
    { paths: { '/assets': { GET: operation('list') } } },
    {
      paths: {
        '/assets': { additionalOperations: { GET: operation('invalid') } },
      },
    },
    {
      paths: {
        '/assets': {
          additionalOperations: { 'BAD METHOD': operation('invalid') },
        },
      },
    },
    { paths: { '/assets': { query: 'invalid' } } },
    { info: {} },
    { components: { schemas: { Invalid: { type: 'invalid' } } } },
  ])('rejects invalid structural input %j with the 3.2 schema', (fields) => {
    expect(validateDocument(api('3.2.1', fields))).toBe(false);
  });
});
