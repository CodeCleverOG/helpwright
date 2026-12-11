/**
 * The pinned official Node build that `helpwright` embeds. Both the build (`scripts/build.ts`) and
 * the third-party notices (`scripts/third-party-notices.ts`) use it: the build for the binary, the
 * notices for the runtime's license.
 *
 * It is downloaded once and checked against nodejs.org's SHA-256 list. Distro builds (e.g.
 * Homebrew) disable SEA, and pinning keeps the binary's runtime independent of the developer's Node.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const NODE_VERSION = '26.13.0';
const CACHE_DIR = join(import.meta.dirname, '..', 'node_modules', '.cache', 'helpwright-build');

/**
 * The extracted folder of the pinned official Node for this machine, downloading it if needed.
 * It holds the `node` binary and the runtime's `LICENSE`.
 */
export async function pinnedNodeDir(): Promise<string> {
  const { platform, arch } = process;
  if (platform !== 'darwin' && platform !== 'linux' && platform !== 'win32') {
    throw new Error(`Building on ${platform} is not supported (macOS, Linux and Windows only).`);
  }
  const windows = platform === 'win32';
  const name = `node-v${NODE_VERSION}-${windows ? 'win' : platform}-${arch}`;
  const dir = join(CACHE_DIR, name);
  if (existsSync(nodeBinary(dir))) return dir;

  const base = `https://nodejs.org/dist/v${NODE_VERSION}`;
  const file = `${name}.${windows ? 'zip' : 'tar.gz'}`;
  process.stderr.write(`pinned-node: downloading ${base}/${file}\n`);
  const sums = await (await fetchOk(`${base}/SHASUMS256.txt`)).text();
  const expected = sums
    .split('\n')
    .find((l) => l.endsWith(`  ${file}`))
    ?.split(' ')[0];
  if (!expected) throw new Error(`${file} is not listed in ${base}/SHASUMS256.txt`);
  const archive = Buffer.from(await (await fetchOk(`${base}/${file}`)).arrayBuffer());
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== expected) throw new Error(`Checksum mismatch for ${file}: ${actual}`);

  mkdirSync(CACHE_DIR, { recursive: true });
  const archivePath = join(CACHE_DIR, file);
  writeFileSync(archivePath, archive);
  // Windows 10 and later ship bsdtar as System32\tar.exe, which also reads zip files. Named by its
  // full path: in Git Bash (GitHub's Windows runners) `tar` is GNU tar, which reads `D:\…` as a
  // remote host and can't open a zip.
  const tar = windows
    ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar';
  execFileSync(tar, ['-xf', archivePath, '-C', CACHE_DIR]);
  rmSync(archivePath);
  return dir;
}

/** Path to the pinned official `node` for this machine, downloading it if needed. */
export async function pinnedNode(): Promise<string> {
  return nodeBinary(await pinnedNodeDir());
}

function nodeBinary(dir: string): string {
  return process.platform === 'win32' ? join(dir, 'node.exe') : join(dir, 'bin', 'node');
}

async function fetchOk(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  return res;
}
