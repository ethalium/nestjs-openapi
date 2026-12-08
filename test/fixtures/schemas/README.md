# Official OpenAPI schema fixtures

These unmodified JSON files are published by the OpenAPI Initiative under the
Apache License 2.0. The adjacent license applies to these fixtures. The versioned
snapshots allow Jest to validate documents offline. [Official schema index](https://spec.openapis.org/oas/#schema-iterations)

| Files | Published schema |
| --- | --- |
| `oas-30.json` | [3.0 draft-04 schema, 2024-10-18](https://spec.openapis.org/oas/3.0/schema/2024-10-18) |
| `oas-31.json`, `oas-31-structure.json` | [3.1 schema-base](https://spec.openapis.org/oas/3.1/schema-base/2026-11-05) and [3.1 structure](https://spec.openapis.org/oas/3.1/schema/2026-11-05) |
| `oas-31-dialect.json`, `oas-31-meta.json` | [3.1 dialect](https://spec.openapis.org/oas/3.1/dialect/2024-11-10) and [3.1 meta-schema](https://spec.openapis.org/oas/3.1/meta/2024-11-10) |
| `oas-32.json`, `oas-32-structure.json` | [3.2 schema-base](https://spec.openapis.org/oas/3.2/schema-base/2026-11-12) and [3.2 structure](https://spec.openapis.org/oas/3.2/schema/2026-11-12) |
| `oas-32-dialect.json`, `oas-32-meta.json` | [3.2 dialect](https://spec.openapis.org/oas/3.2/dialect/2026-02-26) and [3.2 meta-schema](https://spec.openapis.org/oas/3.2/meta/2026-02-26) |

Ajv validates the draft 2020-12 schemas and selected schema instances. Its
draft-04 adapter validates 3.0 documents. The validator binds the OAS dynamic
anchor to the matching base-dialect schema in memory to accommodate Ajv's
resolver. The published fixtures stay intact. These checks cover document structure
and schema shape, with additional tests for method spelling, placement, collisions,
and instance validation. URI and other format assertions and external reference
resolution are outside these tests.
