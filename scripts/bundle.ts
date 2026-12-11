/**
 * How the `helpwright` CLI is bundled with esbuild. `scripts/build.ts` builds with these options;
 * `scripts/third-party-notices.ts` builds with the same ones, to see which packages end up inside.
 */
import { join } from 'node:path';
import type { BuildOptions } from 'esbuild';
import { NODE_VERSION } from './pinned-node.ts';

const ROOT = join(import.meta.dirname, '..');

/** The esbuild options for the CLI bundle. `absWorkingDir` keeps metafile paths root-relative. */
export function cliBundleOptions(outfile: string): BuildOptions {
  return {
    absWorkingDir: ROOT,
    entryPoints: [join(ROOT, 'packages/cli/src/bin.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: `node${NODE_VERSION.split('.')[0] ?? ''}`,
    logLevel: 'warning',
  };
}
