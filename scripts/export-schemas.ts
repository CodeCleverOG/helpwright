/**
 * Writes the contracts as JSON Schema files into `schemas/v<N>/` (`pnpm schemas`).
 * Run it after changing a schema in `packages/core/src/schemas/`; a test fails while the
 * committed files are out of date. Stale `*.json` files in the folder are removed.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSON_SCHEMA_DIR, jsonSchemaFiles } from '../packages/core/src/index.ts';

const dir = join(import.meta.dirname, '..', JSON_SCHEMA_DIR);
const files = jsonSchemaFiles();
mkdirSync(dir, { recursive: true });
for (const name of readdirSync(dir)) {
  if (name.endsWith('.json') && !(name in files)) rmSync(join(dir, name));
}
for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
process.stdout.write(`Wrote ${Object.keys(files).length} schemas to ${JSON_SCHEMA_DIR}/\n`);
