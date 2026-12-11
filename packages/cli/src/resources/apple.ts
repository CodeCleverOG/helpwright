/**
 * iOS and macOS platform files:
 * - `Info.plist`: every `NS…UsageDescription` is a permission, its text the prompt users see;
 *   `CFBundleURLTypes` schemes are deep links (`myapp://*`).
 * - `*.entitlements`: `applinks:` associated domains are universal links (`https://host/*`). The
 *   paths they cover live on the web server (apple-app-site-association), not in the repo.
 */
import { readFileSync } from 'node:fs';
import type { Platform } from '@helpwright/core';
import { slug } from '../artifacts/ids.ts';
import { invalidResource } from './errors.ts';
import { hasBuildVariable, type LinkAt } from './links.ts';
import { literalString, type Fact, type StringFact } from './strings.ts';
import { parseXml, type XmlElement } from './xml.ts';

type PlistValue =
  | { type: 'dict'; line: number; entries: { key: string; line: number; value: PlistValue }[] }
  | { type: 'array'; line: number; items: PlistValue[] }
  | { type: 'string'; line: number; value: string }
  | { type: 'other'; line: number };

function plistValue(el: XmlElement, file: string): PlistValue {
  switch (el.name) {
    case 'dict': {
      const entries: { key: string; line: number; value: PlistValue }[] = [];
      for (let i = 0; i < el.children.length; i += 2) {
        const key = el.children[i];
        const value = el.children[i + 1];
        if (key?.name !== 'key' || value === undefined) {
          throw invalidResource(file, (key ?? el).line, 'a plist <dict> holds <key> + value pairs');
        }
        entries.push({ key: key.text, line: key.line, value: plistValue(value, file) });
      }
      return { type: 'dict', line: el.line, entries };
    }
    case 'array':
      return { type: 'array', line: el.line, items: el.children.map((c) => plistValue(c, file)) };
    case 'string':
      return { type: 'string', line: el.line, value: el.text };
    default:
      return { type: 'other', line: el.line };
  }
}

/** The top-level `<dict>` of a plist file. `file` is relative to the app root. */
export function readPlist(path: string, file: string) {
  const root = parseXml(readFileSync(path, 'utf8'), file);
  const dict = root.name === 'plist' ? root.children[0] : undefined;
  const value = dict === undefined ? undefined : plistValue(dict, file);
  if (value?.type !== 'dict') throw invalidResource(file, root.line, 'expected <plist><dict>');
  return value.entries;
}

const strings = (v: PlistValue | undefined) =>
  v?.type === 'array'
    ? v.items.flatMap((i) => (i.type === 'string' ? [{ value: i.value, line: i.line }] : []))
    : [];

/** `LocationWhenInUse` → `location_when_in_use`, `FaceID` → `face_id`. */
function snake(name: string): string {
  return slug(name.replace(/([a-z\d])([A-Z])/g, '$1_$2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2'));
}

/**
 * Schemes iOS never gives to an app: the system apps own them, so registering one does nothing.
 * (Apple: "Defining a custom URL scheme for your app".)
 */
const SYSTEM_SCHEMES = new Set([
  'http',
  'https',
  'mailto',
  'tel',
  'sms',
  'facetime',
  'facetime-audio',
]);

const USAGE_RE = /^NS(\w+)UsageDescription$/;

export interface PlistFacts {
  permissions: Fact<'permission'>[];
  strings: StringFact[];
  links: LinkAt[];
}

/**
 * Reads an app target's `Info.plist`. Usage texts are written in the app's development language;
 * they're stored under `locale` (the app's default locale), like text written in code.
 */
export function readInfoPlist(
  path: string,
  file: string,
  platform: Extract<Platform, 'ios' | 'macos'>,
  locale: string,
): PlistFacts {
  const extractor = 'resources:info_plist';
  const facts: PlistFacts = { permissions: [], strings: [], links: [] };
  for (const e of readPlist(path, file)) {
    const usage = USAGE_RE.exec(e.key);
    if (usage !== null) {
      const text = e.value.type === 'string' ? e.value.value.trim() : '';
      const description =
        text === '' ? null : literalString(text, locale, { file, line: e.value.line, extractor });
      if (description !== null) facts.strings.push(description);
      facts.permissions.push({
        id: `permission.${platform}.${snake(usage[1] ?? '')}`,
        kind: 'permission',
        source: { file, line: e.line, extractor, confidence: 'exact' },
        platform,
        name: e.key,
        usage_description: description?.id ?? null,
      });
    }
    if (e.key === 'CFBundleURLTypes' && e.value.type === 'array') {
      for (const type of e.value.items) {
        if (type.type !== 'dict') continue;
        const schemes = type.entries.find((t) => t.key === 'CFBundleURLSchemes')?.value;
        for (const s of strings(schemes)) {
          const scheme = s.value.trim();
          if (scheme === '' || SYSTEM_SCHEMES.has(scheme.toLowerCase()) || hasBuildVariable(scheme))
            continue;
          facts.links.push({ pattern: `${scheme}://*`, file, line: s.line, extractor });
        }
      }
    }
  }
  return facts;
}

/** Universal links from an entitlements file: `applinks:example.com` → `https://example.com/*`. */
export function readEntitlements(path: string, file: string): LinkAt[] {
  const domains = readPlist(path, file).find(
    (e) => e.key === 'com.apple.developer.associated-domains',
  )?.value;
  const links: LinkAt[] = [];
  for (const d of strings(domains)) {
    const m = /^applinks:([^?\s]+)/.exec(d.value.trim());
    if (m === null || hasBuildVariable(m[1] ?? '')) continue;
    links.push({
      pattern: `https://${m[1] ?? ''}/*`,
      file,
      line: d.line,
      extractor: 'resources:entitlements',
    });
  }
  return links;
}
