import * as z from 'zod';
import { SCHEMA_VERSION, schemaRegistry } from './common.ts';

/** Folder (relative to the repo root) that holds the exported JSON Schema files. */
export const JSON_SCHEMA_DIR = `schemas/v${SCHEMA_VERSION}`;

/**
 * Every registered contract as JSON Schema (draft 2020-12), keyed by file name (`artifacts-node.json`).
 * Files reference each other by relative `$ref`. Cross-field checks (refinements) can't be
 * expressed in JSON Schema; they run only in the Zod schemas. Output is deterministic.
 */
export function jsonSchemaFiles(): Record<string, string> {
  const { schemas } = z.toJSONSchema(schemaRegistry, {
    target: 'draft-2020-12',
    io: 'input',
    uri: (id) => `${id}.json`,
  });
  const files: Record<string, string> = {};
  for (const id of Object.keys(schemas).sort()) {
    files[`${id}.json`] = `${JSON.stringify(schemas[id], null, 2)}\n`;
  }
  return files;
}
