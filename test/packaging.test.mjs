import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../', import.meta.url));
const packageName = '@ethalium/nestjs-openapi';
const output = join(repository, 'dist');
let consumer;

function run(args, cwd = consumer) {
  return execFileSync(process.execPath, args, { cwd, encoding: 'utf8' });
}

before(() => {
  const npm = process.env.npm_execpath;
  assert.ok(npm, 'Run the packaging checks with npm run lib:test:package.');
  consumer = mkdtempSync(join(output, 'package-test-'));
  const packed = JSON.parse(
    run(
      [npm, 'pack', '--json', '--pack-destination', consumer],
      join(output, 'lib'),
    ),
  );
  const tarball = Array.isArray(packed) ? packed[0] : packed[packageName];
  assert.ok(tarball?.filename, 'npm pack must report the generated filename.');
  writeFileSync(join(consumer, 'package.json'), '{"private":true}\n');

  // Install only the tarball. Its peers are already installed in the workspace.
  run([
    npm,
    'install',
    '--offline',
    '--ignore-scripts',
    '--legacy-peer-deps',
    '--no-package-lock',
    '--no-audit',
    '--no-fund',
    join(consumer, tarball.filename),
  ]);
});

after(() => {
  if (consumer) {
    const directory = realpathSync(consumer);
    assert.equal(dirname(directory), realpathSync(output));
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the installed package exposes its native ESM build and preserves deep imports', () => {
  const installed = join(consumer, 'node_modules', packageName);
  const manifest = JSON.parse(
    readFileSync(join(installed, 'package.json'), 'utf8'),
  );
  assert.equal(manifest.type, 'module');
  assert.equal(manifest.exports['.'].default, './index.js');
  assert.ok(!existsSync(join(installed, 'index.mjs')));
  assert.ok(!existsSync(join(installed, 'index.d.mts')));

  writeFileSync(
    join(consumer, 'consumer.mjs'),
    `
      import assert from 'node:assert/strict';
      import * as api from '${packageName}';
      import * as deep from '${packageName}/openapi.converter';
      import * as deepWithExtension from '${packageName}/openapi.converter.js';
      import { OAQueryMethod } from '${packageName}/decorators/routes/query.decorator';
      assert.strictEqual(deep, deepWithExtension);
      assert.strictEqual(deep.OpenApiConverter, api.OpenApiConverter);
      assert.strictEqual(api.OAQueryMethod, OAQueryMethod);

      const document = { openapi: '3.0.4', info: { title: 'Test API', version: '1' }, paths: {} };
      assert.equal(new api.OpenApiConverter().convert('3.2.0', document).openapi, '3.2.0');
    `,
  );
  run(['consumer.mjs']);
});

test(
  'Node require(esm) loads the same classes and metadata stores',
  {
    skip: !process.features.require_module,
  },
  () => {
    writeFileSync(
      join(consumer, 'interop.cjs'),
      `
      const assert = require('node:assert/strict');
      const cjs = require('${packageName}');
      import('${packageName}').then((esm) => {
        assert.strictEqual(cjs.OpenApiConverter, esm.OpenApiConverter);
        assert.strictEqual(cjs.STORES, esm.STORES);
      });
    `,
    );
    run(['interop.cjs']);
  },
);

test('TypeScript resolves root and deep declarations for ESM consumers', () => {
  writeFileSync(
    join(consumer, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        module: 'NodeNext',
        target: 'ES2023',
        strict: true,
        noEmit: true,
        types: ['node'],
      },
      files: ['consumer.mts'],
    }),
  );
  writeFileSync(
    join(consumer, 'consumer.mts'),
    `
      import { OpenApiConverter, type OpenApiTargetVersion } from '${packageName}';
      import { OpenApiConverter as DeepConverter } from '${packageName}/openapi.converter';
      import { OAQueryMethod } from '${packageName}/decorators/routes/query.decorator.js';
      const target: OpenApiTargetVersion = '3.2.0';
      const converter: DeepConverter = new OpenApiConverter();
      converter.convert(target, { openapi: '3.0.4', info: { title: 'Test API', version: '1' }, paths: {} });
      OAQueryMethod();
    `,
  );
  run([
    join(repository, 'node_modules', 'typescript', 'bin', 'tsc'),
    '-p',
    'tsconfig.json',
  ]);
});
