<p align="center" style="font-size: 40px;">NestJS Swagger/OpenAPI - Extended Decorators</p>

<p align="center">Extended functionalities/decorators for the official <a href="https://github.com/nestjs/swagger">@nestjs/swagger</a> package</p>
<p align="center">
    <a href="https://www.npmjs.com/package/@ethalium/nestjs-openapi" target="_blank"><img src="https://img.shields.io/npm/v/@ethalium/nestjs-openapi.svg" alt="NPM Version" /></a>
    <a href="https://www.npmjs.com/package/@ethalium/nestjs-openapi" target="_blank"><img src="https://img.shields.io/npm/l/@ethalium/nestjs-openapi.svg" alt="Package License" /></a>
    <a href="https://www.npmjs.com/package/@ethalium/nestjs-openapi" target="_blank"><img src="https://img.shields.io/npm/dm/@ethalium/nestjs-openapi.svg" alt="NPM Downloads" /></a>
    <a href="https://www.npmjs.com/package/@ethalium/nestjs-openapi" target="_blank"><img src="https://img.shields.io/bundlephobia/min/@ethalium/nestjs-openapi?label=size" alt="Package Size" /></a>
</p>

## Installation
To begin using it, we first install the required dependencies:
```
npm install --save @ethalium/nestjs-openapi @nestjs/swagger
```

## ECMAScript modules

The npm package ships a native ESM build with TypeScript declarations.

```typescript
import { OpenApiModule, OAQueryMethod } from '@ethalium/nestjs-openapi';
```

Existing package deep imports work with or without the `.js` extension. In a
NodeNext TypeScript application, use `.js` for relative imports.

CommonJS applications can load the package with dynamic `import()`. Synchronous
`require()` uses Node's ESM interoperability, available by default from Node 20.19
on the 20.x line and Node 22.12 on the 22.x line.
[Node.js module loading](https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require)

Run `npm run lib:test:package` to verify the native ESM entry points and declarations
from an installed tarball.

## Bootstrap
Once the installation is done, we need to initialize the OpenAPI wrapper using the `OpenApiModule`:

```typescript
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from "@nestjs/swagger";
import { OpenApiModule } from '@ethalium/nestjs-openapi';
import { AppModule } from './app.module.js';

async function bootstrap() {
  
  // create application
  const app = await NestFactory.create(AppModule);
  
  // create document builder
  const config = OpenApiModule.createDocumentBuilder({
    title: 'Cats example',
    description: 'The cats API description',
    version: '1.0',
  });
  
  // create document from builder
  const document = OpenApiModule.createDocument(app, config.build(), {
    ...
  });
  
  // setup swagger
  SwaggerModule.setup('api', app, document);
  
  // start server
  await app.listen(process.env.PORT ?? 3000);
  
}

bootstrap();

```

## OpenAPI version conversion

Generate with the default Swagger source configuration and pass an exact target to
`OpenApiModule.createDocument`.

```typescript
const config = OpenApiModule.createDocumentBuilder({
  title: 'Assets API',
  version: '1.0.0',
});

const document = OpenApiModule.createDocument(app, config.build(), {
  convertTo: '3.2.0',
});
```

When `convertTo` selects 3.2 and the installed Swagger release drops methods
unsupported by older specifications, document generation starts at the requested
3.2 version. Swagger's schema generation rules apply in that case. The converter
and its schema conversion options still apply when upgrading an existing document.

| Family | Supported exact versions | Family alias resolves to |
| --- | --- | --- |
| 3.0 | 3.0.0 through 3.0.4 | 3.0.4 |
| 3.1 | 3.1.0 through 3.1.2 | 3.1.2 |
| 3.2 | 3.2.0 and 3.2.1 | 3.2.1 |

The source `openapi` field requires an exact supported version. Explicit targets are
written verbatim. Alias resolution uses the package's release list without a network
request. Malformed strings, prereleases, unknown versions, and patch or family
downgrades produce errors. The supported cross-family paths are 3.0 → 3.1,
3.1 → 3.2, and 3.0 → 3.1 → 3.2. Same-version calls return the original object.
Forward upgrades return an independent document, and a patch-only upgrade updates
the version without running the cross-family migrations.
[Official release list](https://spec.openapis.org/oas/)

The converter also accepts an existing document.

```typescript
const converter = new OpenApiConverter();
const v31 = converter.convert('3.1.2', v30, { nullableMode: 'strict' });
const v32 = converter.convert('3.2', v31);
```

### HTTP operations and QUERY

GET, PUT, POST, DELETE, OPTIONS, HEAD, PATCH, and TRACE are native in all supported
families. The converter writes the corresponding lowercase Path Item field.
Use `@OAQueryMethod` for a QUERY endpoint with a JSON request body.

```typescript
import { Body, Controller } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { OAQueryMethod } from '@ethalium/nestjs-openapi';

class SearchAssetsDto {
  @ApiProperty()
  name!: string;
}

@Controller('assets')
export class AssetsController {
  @OAQueryMethod({
    operationId: 'searchAssets',
    body: SearchAssetsDto,
  })
  search(@Body() filter: SearchAssetsDto) {
    return { name: filter.name };
  }
}
```

OpenAPI 3.2 uses the native `query` field with the original operation and request
body. OpenAPI 3.2-capable documentation tools such as Scalar can consume that
document. Swagger releases that filter non-native methods omit them from generated
3.0 and 3.1 documents. If Swagger supplies an unsupported operation in an older
document, the package stores it in the registered `x-oai-additionalOperations`
extension. The converter promotes QUERY from that extension to native `query` and
moves other methods into `additionalOperations` when upgrading to 3.2.
Custom tokens retain their case. The converter accepts case variants of native names
in legacy Path Item fields and the registered extension. In a pre-existing 3.2-style
map being migrated to 3.2, only canonical uppercase method tokens are eligible for
promotion. Invalid tokens and collisions produce errors with the method and document
location. A collision can be resolved by correcting the source definitions.
[OpenAPI 3.2 Path Item Object](https://spec.openapis.org/oas/v3.2.1.html#path-item-object)
· [Additional operations extension](https://spec.openapis.org/registry/extension/x-oai-additionalOperations.html)

Custom operation transformers run before generated methods are moved into their
version-specific maps. Returning a replacement operation preserves it during that move.

### Schema migration

- A typed 3.0 schema with `nullable: true` gains `null` in its type array. Existing
  enums, compositions, and other assertions still apply. For example, an enum
  without null still rejects it.
- Compatibility mode is the default. It recognizes the NestJS-style typeless
  nullable wrapper containing a single `allOf` reference and preserves the previous
  ability to accept null for that idiom. Strict mode removes the obsolete flag
  without inferring nullability. `$ref` siblings on a 3.0 schema reference are
  ignored by the source specification. The upgrade discards ignored non-extension
  siblings so their constraints cannot become active. On other 3.0 Reference
  Objects, ignored `summary` and `description` are removed for the same reason.
  Existing 3.1 Reference Object and Schema Object siblings are preserved.
- Boolean exclusive bounds become numeric bounds. A true flag requires a finite
  corresponding boundary. False leaves the inclusive constraint in place.
- A schema-level `example` becomes an entry in `examples` and is appended after
  existing array entries. Examples on media types, parameters, headers, and vendor
  payloads remain in their original form.
- `format: byte` and legacy `format: base64` become `contentEncoding: base64`
  when compatible with existing annotations. Simple inline binary bodies use the
  media type already specified for the request or response. For example,
  `application/octet-stream` can describe a raw body without a string constraint.
  Inline multipart files and file arrays use their part encoding or the 3.0
  default `application/octet-stream`. Existing encoding and media type metadata
  are preserved. Referenced or constrained binary schemas and unknown wire
  representations may retain the legacy format for manual review.
- Explicit document and schema dialect declarations are preserved. 3.0 schema
  rewrites are skipped where an explicit dialect applies. 3.1-to-3.2 conversion
  preserves schema keywords and boolean schemas.

Use `conversionOptions` during NestJS document generation to select strict mode
or receive compatibility diagnostics. The diagnostic includes the JSON Pointer and
exact versions of the stage that emitted it.

```typescript
const document = OpenApiModule.createDocument(app, config.build(), {
  convertTo: '3.2.1',
  conversionOptions: {
    nullableMode: 'strict',
    onDiagnostic: (diagnostic) => console.warn(diagnostic.message, diagnostic.path),
  },
});
```

### Webhooks, references, and validation

The 3.0-to-3.1 stage promotes a root `x-webhooks` map when it contains recognizable
webhook Path Items, including reference entries. The extension has no universal
meaning. Unrecognized payloads are preserved, and a name collision with a native
webhook fails conversion. Both stages traverse operations in paths, native webhooks,
component Path Items, and callbacks, including callbacks nested under additional
operations.

Reference URLs and fragments are preserved unless a referenced field moves
within the document. The converter updates document-local JSON Pointers in known
reference fields when it moves their targets. External resources and schema resources
with their own `$id` are outside that relocation scope. The converter performs no
external dereferencing or network requests. Validate external documents and references
with the same dialect and base URI used by the tools that consume the output.

Conversion checks versions, collisions, method maps, and selected malformed schema
keywords. The test suite also validates complete documents with pinned official OpenAPI
schemas and tests selected schema instance semantics independently. The converter
does not run full structural or semantic validation at runtime. Validate production
descriptions with your own toolchain, especially when Swagger is configured to emit
3.1 or 3.2 directly, or when formats, serialization, custom vocabularies, or external
references affect behavior. Target-only features such as querystring parameters,
streaming item schemas, tag hierarchies, and new security flows require explicit
source configuration. [OpenAPI 3.0-to-3.1 migration guide](https://learn.openapis.org/upgrading/v3.0-to-v3.1.html)
· [OpenAPI 3.1-to-3.2 migration guide](https://learn.openapis.org/upgrading/v3.1-to-v3.2.html)

### Conversion compatibility matrix

| Feature | 3.0 → 3.1 | 3.1 → 3.2 |
| --- | --- | --- |
| Native operations and TRACE | Normalized | Normalized |
| QUERY | Registered extension | Native `query` |
| Other HTTP methods | Registered extension | `additionalOperations` |
| Nested callbacks and component Path Items | Traversed | Traversed |
| Schemas, parameters, headers, bodies, responses, and encodings | Traversed | Traversed for references |
| Nullable and boolean exclusive constraints | Converted | Existing schema semantics preserved |
| Schema examples | Migrated to `examples` | Preserved |
| Base64 and binary | Contextual migration | Preserved |
| Webhooks | Recognized `x-webhooks` promoted | Native webhooks traversed |
| Unrelated vendor extensions | Preserved | Preserved |
| Source document | Independent upgrade | Independent upgrade |

## Function: `OpenApi.createDocumentBuilder`
The DocumentBuilder class is used to configure the OpenAPI document. It extends the `DocumentBuilder` class from `@nestjs/swagger` package and gives you the ability to define the properties while constructing the class.

## Function: `OpenApi.createDocument`
The `createDocument` method is used to create the OpenAPI document. It runs the custom OpenAPI builder to build additional schema's like `TagGroups`, `TagNames`, `ResponseOverrides`, ect.

### Options

---
#### `convertTo` and `conversionOptions`

Select a supported target version and optionally configure conversion behavior.
See [OpenAPI version conversion](#openapi-version-conversion) for the version table
and examples.

---
#### `uniqueTagGroupTags`: boolean
Indicates if the tags in a tagGroup should be unique for this group. 
* If set to `true`, all tags in a specific tagGroup will have the group name as a prefix and the original name will be set as 'x-displayName' to avoid duplicate tags in the generated OpenAPI document.
* If set to `false` or undefined, the tags will be added to the groups without transforming the name.

---
#### `uniqueTagGroupTagNameFactory`: (groupName: string, tagName: string) => string
A factory function that generates a custom model name for a tag in a tag group. It allows customization of naming conventions for tags programmatically. By default, the groupName and tagName will be joined together and put
through a `pascalCase` function.

---
#### `tagGroupUngrouped`: boolean|string|Omit<IOpenApiTagGroupMetadata, 'tags'>
Represents either a string or an object containing tag group metadata. If set to string or object, it will be used to define the default tag group for all endpoints that have no explicit tag group assigned. If true, it will add all ungrouped tags to the group "Ungrouped". If false or empty, endpoints that have no tag group will not be grouped.

---
#### `responseOverrides`: IOpenApiDocumentOverrideResponses
Represents optional response overrides that can be applied to refine or replace the OpenAPI response behavior for specific API request status codes.

```typescript
{
  responseOverrides: {

    // wrapps a response in the success response model. The original response will be stored under the 'data' key.
    '2XX': {
      type: HttpSuccessResponse,
      subKey: 'data'  
    },
    
    // overrides the default error response model (4XX and 5XX).
    'error': HttpErrorResponse,
      
  }
}
```

---
#### `responseOverrideModelNameFactory`: (overrideName: string, responseType: string) => string
A factory function that generates a custom model name for a response override. It allows customization of naming conventions for response overrides programmatically. Only applicable when using the `responseOverrides` option, for overrides that have a `subKey` defined, and if the `responseType` does either have a type or schema with `type` defined.

---
#### `transformers`: IOpenApiTransformer[]
An optional array of transformers that implement the `IOpenApiTransformer` interface. Each transformer is responsible for modifying or transforming OpenAPI document data to meet specific customization or processing requirements.

#### Transformers
* `DocumentTransformer`: Modifies the entire OpenAPI document.
* `OperationTransformer`: Modifies the OpenAPI operation.
* `OperationExtensionTransformer`: Modifies the OpenAPI operation extension.

#### Example:

```typescript
{
  transformers: [
    createDocumentTransformer({
      transform: (document: OpenAPIObject) => document,
    }),
    createOperationTransformer({
      transform: (context: IOpenApiOperationTransformContext) => context.operation,
    }),
    createOperationExtensionTransformer({
      extension: 'x-permissions',
      transform: (context: IOpenApiOperationExtensionTransformContext) => context.properties,
    })
  ]
}
```

---
#### `defaultOperationExtensions`, `defaultPropertyExtensions`: Record<IOpenApiExtensionKey, any>
Adds additional extensions to each operation and property. Can be useful for default extensions like `x-order`.

## Decorators
Decorators are used to add additional metadata to the controllers and endpoints. Some decorators are not documented here, because they're mainly used internally.

### `@OAController()` *Controller*
Invokes the `@Controller` decorator and adds the possibility to define OpenAPI metadata for the controller like `tags`, `tagGroups`, `headers`, `query parameters`, ect.

#### Schemas
* `@OAController(options?: OAControllerOptions)`
* `@OAController(path: string, options?: OAControllerOptions)`
* `@OAController(path: string, exclude?: false)`

#### Example
```typescript
@OAController('/', {...})
export class CatsController {
  
}
```

---
### `@OARoute` `@OAQueryMethod` `@OAGet` `@OAPost` `@OAPut` `@OAPatch` `@OADelete` *Method*
Invokes the corresponding `@QueryMethod`, ``@Get`, `@Post`, `@Put`, `@Patch`, `@Delete` decorators and adds the possibility to define OpenAPI metadata for the endpoint like `summary`, `description`, `parameters`, `responses`, ect.`

#### Schemas
* `@OAGet(options?: OARouteOptions)`
* `@OAGet(path: string, options?: OARouteOptions)`
* `@OAGet(path: string, exclude?: false)`
* ...

#### Example
```typescript
@OAController('/')
export class CatsController {
  
  @OAGet('/', {
    summary: 'Find all cats',
    description: 'Returns all cats from the database',
    response: [Cats]
  })
  findAll(): Cats[] {
    return this.catsService.findAll();
  }

}
```

---
### `@OAError` *Controller, Method*
Adds the `responses` metadata to the endpoint to define the OpenAPI response model for the specified error status code.

#### Schemas
* `@OABadRequest(options?: IOpenApiErrorOptions)`
* `@OABadRequest(description?: string, options?: IOpenApiErrorOptions)`
* `@OABadRequest(type: IOpenApiErrorType, description?: string, options?: IOpenApiErrorOptions)`

#### Example
```typescript
@OAController('/')
export class CatsController {

  @OAGet('/', {
    summary: 'Find all cats',
    description: 'Returns all cats from the database',
    response: [Cats]
  })
  @OAUnauthorized(HttpErrorResponse, "You're not authorized to access this resource.")
  findAll(): Cats[] {
    throw new BadRequestException('Invalid request');
  }

}
```

---
### `@OAProperty` *Property*
Adds properties to the OpenAPI schema for the specified class property. Invokes the `@ApiProperty` decorator from `@nestjs/swagger` package.
The library provides various decorators to add additional metadata to the OpenAPI schema. Every decorator looks like `@OA*Property` and `@OA*PropertyOptionsl`.

* `@OAStringProperty`, `@OAStringPropertyOptional`: Adds a string property to the OpenAPI schema.
* `@OANumberProperty`, `@OANumberPropertyOptional`: Adds a number property to the OpenAPI schema.
* `@OABooleanProperty`, `@OABooleanPropertyOptional`: Adds a boolean property to the OpenAPI schema.
* `@OATypeProperty`, `@OATypePropertyOptional`: Adds a nested classRef property to the OpenAPI schema.
* `@OAObjectProperty`, `@OAObjectPropertyOptional`: Adds an object property to the OpenAPI schema.
* `@OAEnumProperty`, `@OAEnumPropertyOptional`: Adds an enum property to the OpenAPI schema.
* `@OAAnyOfProperty`, `@OAAnyOfPropertyOptional`: Adds an anyOf property to the OpenAPI schema.`
* `@OAAllOfProperty`, `@OAAllOfPropertyOptional`: Adds an oneOf property to the OpenAPI schema.`
* `@OAOneOfProperty`, `@OAOneOfPropertyOptional`: Adds an oneOf property to the OpenAPI schema.`

---
### `@OATag`, `@OATags` *Controller*, *Method*
Adds the `tags` metadata to the endpoint to define the OpenAPI tag for the specified controller or method. Additional options like displayName and trait are available to set.

#### Example
```typescript
@OATag('Cats')
@OAController('/')
export class CatsController {
  
  @OATag('Find all cats')
  @OAGet('/', {
    summary: 'Find all cats',
    description: 'Returns all cats from the database',
    response: [Cats]
  })
  @OAUnauthorized(HttpErrorResponse, "You're not authorized to access this resource.")
  findAll(): Cats[] {
    throw new BadRequestException('Invalid request');
  }

}
```

### `@OATagGroup` *Module*, *Controller*, *Method*
Adds the `tagGroups` metadata to the controller or method to define the OpenAPI tag group for the specified controller or method.
* *Module*: Adds the tag group to the entire controllers in the module.
* *Controller*: Adds the tag group to the controller.
* *Method*: Adds the tag group to the method.

#### Example:
```typescript
@OATagGroup('Cats API')
@Module({...})
export class CatsModule {}
```

### `@OAExtension` *Controller*, *Method*
Adds a custom OpenAPI extension by invoking `@ApiExtension` and adding additional metadata to it to use a `transformer` to manipulate the operation based on the extension.
* *Controller*: Adds the extension to the controller.
* *Method*: Adds the extension to the method.

#### Example:
```typescript
@OAExtension('x-permissions', ['read'])
@OAController({...})
export class CatsController {}
```