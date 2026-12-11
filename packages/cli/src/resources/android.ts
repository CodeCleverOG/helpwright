/**
 * `AndroidManifest.xml`: permissions users see, and deep links.
 *
 * Only the app's own manifest (`android/app/src/main`) is read: the debug and profile manifests
 * aren't in release builds, and permissions that plugins add are merged at build time (an app
 * can remove one with `tools:node="remove"`, which is honored here).
 */
import { readFileSync } from 'node:fs';
import { invalidResource } from './errors.ts';
import { slug } from '../artifacts/ids.ts';
import { hasBuildVariable, type LinkAt } from './links.ts';
import type { Fact } from './strings.ts';
import { parseXml, type XmlElement } from './xml.ts';

const PREFIX = 'android.permission.';

/**
 * Permissions users are asked for or switch on in Settings. Every other permission (INTERNET,
 * WAKE_LOCK, FOREGROUND_SERVICE…) is granted silently at install, so users never see it.
 * Source: Android's permission reference, protection level `dangerous` (runtime prompts), plus
 * the special app access pages in Settings. Health Connect permissions (`android.permission.health.*`)
 * are runtime permissions too.
 */
const USER_FACING = new Set(
  [
    // Runtime ("dangerous") permissions
    'ACCEPT_HANDOVER',
    'ACCESS_BACKGROUND_LOCATION',
    'ACCESS_COARSE_LOCATION',
    'ACCESS_FINE_LOCATION',
    'ACCESS_MEDIA_LOCATION',
    'ACTIVITY_RECOGNITION',
    'ADD_VOICEMAIL',
    'ANSWER_PHONE_CALLS',
    'BLUETOOTH_ADVERTISE',
    'BLUETOOTH_CONNECT',
    'BLUETOOTH_SCAN',
    'BODY_SENSORS',
    'BODY_SENSORS_BACKGROUND',
    'CALL_PHONE',
    'CAMERA',
    'GET_ACCOUNTS',
    'NEARBY_WIFI_DEVICES',
    'POST_NOTIFICATIONS',
    'PROCESS_OUTGOING_CALLS',
    'READ_CALENDAR',
    'READ_CALL_LOG',
    'READ_CONTACTS',
    'READ_EXTERNAL_STORAGE',
    'READ_MEDIA_AUDIO',
    'READ_MEDIA_IMAGES',
    'READ_MEDIA_VIDEO',
    'READ_MEDIA_VISUAL_USER_SELECTED',
    'READ_PHONE_NUMBERS',
    'READ_PHONE_STATE',
    'READ_SMS',
    'RECEIVE_MMS',
    'RECEIVE_SMS',
    'RECEIVE_WAP_PUSH',
    'RECORD_AUDIO',
    'SEND_SMS',
    'USE_SIP',
    'UWB_RANGING',
    'WRITE_CALENDAR',
    'WRITE_CALL_LOG',
    'WRITE_CONTACTS',
    'WRITE_EXTERNAL_STORAGE',
    // Special app access (a page in Settings, or a system dialog)
    'ACCESS_NOTIFICATION_POLICY',
    'MANAGE_EXTERNAL_STORAGE',
    'MANAGE_MEDIA',
    'PACKAGE_USAGE_STATS',
    'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    'REQUEST_INSTALL_PACKAGES',
    'SCHEDULE_EXACT_ALARM',
    'SYSTEM_ALERT_WINDOW',
    'USE_FULL_SCREEN_INTENT',
    'WRITE_SETTINGS',
  ].map((p) => PREFIX + p),
);

export const isUserFacing = (name: string) =>
  USER_FACING.has(name) || name.startsWith(`${PREFIX}health.`);

const VIEW = 'android.intent.action.VIEW';
const BROWSABLE = 'android.intent.category.BROWSABLE';

const removed = (el: XmlElement) => /^remove/.test(el.attrs['tools:node'] ?? '');

/** The path part of a `<data>` element as a pattern, or null when it has none. */
function pathOf(d: XmlElement): string | null {
  const a = (k: string) => d.attrs[`android:${k}`];
  const path = a('path');
  if (path !== undefined) return path;
  const prefix = a('pathPrefix');
  if (prefix !== undefined) return `${prefix}*`;
  // Android's pathPattern: `.*` is "anything"; written as `*` like the other patterns.
  const pattern = a('pathPattern');
  if (pattern !== undefined) return pattern.replaceAll('.*', '*');
  const suffix = a('pathSuffix');
  if (suffix !== undefined) return `*${suffix}`;
  return a('pathAdvancedPattern') ?? null;
}

/**
 * The links of one `VIEW` + `BROWSABLE` intent filter, one per `<data>` line, as the developer
 * wrote them. Android merges every scheme × host × path of a filter, which would turn one filter
 * with 50 hosts into thousands of links nobody uses. Instead, a line with a host borrows what it
 * lacks from the lines without a host: their schemes (`<data scheme="https"/>` above
 * `<data host="x.com" pathPrefix="/a"/>`) and their paths. A filter without any host is
 * `scheme://*` (Android ignores paths without a host).
 */
function filterLinks(filter: XmlElement): { pattern: string; line: number }[] {
  const data = filter.children.filter((c) => c.name === 'data');
  const host = (d: XmlElement) => d.attrs['android:host'];
  const pool = data.filter((d) => host(d) === undefined);
  const poolSchemes = pool.flatMap((d) => d.attrs['android:scheme'] ?? []);
  const poolPaths = pool.flatMap((d) => pathOf(d) ?? []);
  const withHost = data.filter((d) => host(d) !== undefined);
  if (withHost.length === 0) {
    return pool.flatMap((d) => {
      const s = d.attrs['android:scheme'];
      return s === undefined ? [] : [{ pattern: `${s}://*`, line: d.line }];
    });
  }
  const links: { pattern: string; line: number }[] = [];
  for (const d of withHost) {
    const scheme = d.attrs['android:scheme'];
    const port = d.attrs['android:port'];
    const authority = `${host(d) ?? ''}${port === undefined ? '' : `:${port}`}`;
    const own = pathOf(d);
    const paths = own !== null ? [own] : poolPaths.length > 0 ? poolPaths : ['/*'];
    for (const s of scheme !== undefined ? [scheme] : poolSchemes) {
      for (const p of paths) {
        links.push({
          pattern: `${s}://${authority}${p.startsWith('/') ? '' : '/'}${p}`,
          line: d.line,
        });
      }
    }
  }
  return links;
}

export interface ManifestFacts {
  permissions: Fact<'permission'>[];
  links: LinkAt[];
}

/** Reads an `AndroidManifest.xml`. `file` is its path relative to the app root. */
export function readAndroidManifest(path: string, file: string): ManifestFacts {
  const root = parseXml(readFileSync(path, 'utf8'), file);
  if (root.name !== 'manifest') throw invalidResource(file, root.line, 'expected <manifest>');
  const permissions = new Map<string, Fact<'permission'>>();
  for (const el of root.children) {
    if (el.name !== 'uses-permission' && el.name !== 'uses-permission-sdk-23') continue;
    const name = el.attrs['android:name'];
    if (name === undefined || removed(el) || !isUserFacing(name)) continue;
    const id = `permission.android.${slug(name.slice(PREFIX.length))}`;
    if (permissions.has(id)) continue;
    permissions.set(id, {
      id,
      kind: 'permission',
      source: { file, line: el.line, extractor: 'resources:android_manifest', confidence: 'exact' },
      platform: 'android',
      name,
      usage_description: null,
    });
  }
  const links: LinkAt[] = [];
  const app = root.children.find((c) => c.name === 'application');
  for (const activity of app?.children ?? []) {
    if (activity.name !== 'activity' && activity.name !== 'activity-alias') continue;
    for (const filter of activity.children) {
      if (filter.name !== 'intent-filter') continue;
      const has = (tag: string, name: string) =>
        filter.children.some((c) => c.name === tag && c.attrs['android:name'] === name);
      if (!has('action', VIEW) || !has('category', BROWSABLE)) continue;
      for (const { pattern, line } of filterLinks(filter)) {
        if (hasBuildVariable(pattern)) continue;
        links.push({ pattern, file, line, extractor: 'resources:android_manifest' });
      }
    }
  }
  return { permissions: [...permissions.values()], links };
}
