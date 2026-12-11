/** The name users see under the app's icon, for the title of `helpwright export`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appDisplayName } from '../src/dart/app-name.ts';
import { tempDir } from './fake-project.ts';

const MANIFEST = 'android/app/src/main/AndroidManifest.xml';
const STRINGS = 'android/app/src/main/res/values/strings.xml';
const PLIST = 'ios/Runner/Info.plist';

function app(files: Record<string, string>): string {
  const dir = tempDir();
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}
const manifest = (label: string) =>
  `<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:label="${label}"/></manifest>`;
const plist = (entries: Record<string, string>) =>
  `<?xml version="1.0"?><plist version="1.0"><dict>${Object.entries(entries)
    .map(([k, v]) => `<key>${k}</key><string>${v}</string>`)
    .join('')}</dict></plist>`;

describe('appDisplayName', () => {
  it("reads Android's label first", () => {
    const dir = app({
      [MANIFEST]: manifest('Morning Notes'),
      [PLIST]: plist({ CFBundleDisplayName: 'Old Name' }),
    });
    expect(appDisplayName(dir, 'morning_notes')).toBe('Morning Notes');
  });

  it('follows a label to its string resource, entities read', () => {
    const dir = app({
      [MANIFEST]: manifest('@string/app_name'),
      [STRINGS]: '<resources><string name="app_name">Tom &amp; Jerry</string></resources>',
    });
    expect(appDisplayName(dir, 'tj')).toBe('Tom & Jerry');
  });

  it("falls back to iOS's display name, then its bundle name, passing over build variables", () => {
    expect(
      appDisplayName(
        app({
          [MANIFEST]: manifest('${appName}'),
          [PLIST]: plist({ CFBundleDisplayName: 'Time Lapse' }),
        }),
        'time_lapse',
      ),
    ).toBe('Time Lapse');
    expect(
      appDisplayName(
        app({
          [PLIST]: plist({ CFBundleDisplayName: '$(PRODUCT_NAME)', CFBundleName: 'Harbor' }),
        }),
        'harbor',
      ),
    ).toBe('Harbor');
  });

  it('is the package name with no platform files, a missing string or files that do not parse', () => {
    expect(appDisplayName(app({}), 'shoply')).toBe('shoply');
    expect(appDisplayName(app({ [MANIFEST]: manifest('@string/missing') }), 'shoply')).toBe(
      'shoply',
    );
    expect(appDisplayName(app({ [MANIFEST]: '<manifest', [PLIST]: 'not xml' }), 'shoply')).toBe(
      'shoply',
    );
  });
});
