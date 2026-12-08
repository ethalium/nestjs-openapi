# Changelog

## 0.7.0-rc.0

### Breaking changes

- Require NestJS 12 or later. Upgrade `@nestjs/common`, `@nestjs/core`, and `@nestjs/swagger` together and use a Node.js release supported by NestJS 12. [NestJS 12 migration guide](https://docs.nestjs.com/migration-guide)
- Publish a single native ESM build with TypeScript declarations and the existing package subpaths. CommonJS callers can load it with dynamic `import()` or use synchronous `require()` on Node.js releases that support `require(esm)`.
- Conversion now rejects malformed, prerelease, and unsupported OpenAPI versions, as well as family and patch downgrades. Select an exact supported target at or above the source version or use a family alias.

### Added

- Support exact OpenAPI targets `3.0.0` through `3.0.4`, `3.1.0` through `3.1.2`, and `3.2.0` through `3.2.1`. The `3.0`, `3.1`, and `3.2` aliases select the latest supported patch in each family.
- Add strict and compatibility modes for nullable schema conversion, plus an optional diagnostic callback for typeless nullable references and ambiguous binary formats.
- Expose typed QUERY operations, additional operation maps, and component Path Items in generated documents.
- Add regression and NestJS integration tests with offline OpenAPI schema validation, plus ESM and TypeScript consumer checks against the packed npm artifact.

### Changed

- When a 3.2 target is requested and Swagger filters non-native methods from earlier specifications, generate the requested 3.2 version directly. Swagger applies its schema generation rules and emits native `query` and `additionalOperations`. Generation for 3.0 and 3.1 follows Swagger's method filtering. The example app explicitly targets 3.2.0.
- Upgrade schema examples, boolean exclusive bounds, and binary and Base64 formats at their OpenAPI-defined locations during 3.0 conversion. Preserve explicit schema dialect declarations.
- Promote recognized `x-webhooks` maps and reject name collisions. Remove ignored 3.0 reference siblings that would gain meaning in newer versions, and update local pointers when a referenced operation or schema field moves.
- Run custom operation transformers before placing generated methods in version-specific operation maps so replacement operations survive that step.

### Fixed

- Keep TRACE native in OpenAPI 3.0 and 3.1. Normalize native operation field names and report collisions with their document location.
- Promote QUERY to native `query` when converting to 3.2. Preserve request bodies, callbacks, security, and other operation metadata. Move remaining methods to `additionalOperations` and preserve their token case.
- Convert nested callback operations, webhooks, and component Path Items, including operations inside additional method maps.
- Preserve enum and composition assertions when making an explicitly typed schema nullable.
