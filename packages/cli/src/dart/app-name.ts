/**
 * The name users see under the app's icon, for the title of what Helpwright writes for them (`helpwright export
 * kb`): Android's `android:label` (or the string resource it names), else iOS's
 * `CFBundleDisplayName`, then `CFBundleName`, else the package name in `pubspec.yaml`. A name the
 * build fills in (`${APP_NAME}`, `$(PRODUCT_NAME)`) or a file that doesn't parse is passed over.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPlist } from '../resources/apple.ts';
import { hasBuildVariable } from '../resources/links.ts';
import { parseXml } from '../resources/xml.ts';

const ANDROID = 'android/app/src/main';
const IOS_PLIST = 'ios/Runner/Info.plist';

const usable = (name: string | undefined): name is string =>
  name !== undefined && name.trim() !== '' && !hasBuildVariable(name);

function androidLabel(appDir: string): string | undefined {
  const manifest = `${ANDROID}/AndroidManifest.xml`;
  if (!existsSync(join(appDir, manifest))) return undefined;
  const root = parseXml(readFileSync(join(appDir, manifest), 'utf8'), manifest);
  const label = root.children.find((c) => c.name === 'application')?.attrs['android:label'];
  const ref = label === undefined ? null : /^@string\/([\w.]+)$/.exec(label);
  if (!ref) return label?.startsWith('@') ? undefined : label;
  const strings = `${ANDROID}/res/values/strings.xml`;
  if (!existsSync(join(appDir, strings))) return undefined;
  const res = parseXml(readFileSync(join(appDir, strings), 'utf8'), strings);
  return res.children.find((c) => c.name === 'string' && c.attrs.name === ref[1])?.text;
}

function iosName(appDir: string): string | undefined {
  if (!existsSync(join(appDir, IOS_PLIST))) return undefined;
  const entries = readPlist(join(appDir, IOS_PLIST), IOS_PLIST);
  const value = (key: string) => {
    const v = entries.find((e) => e.key === key)?.value;
    return v?.type === 'string' ? v.value : undefined;
  };
  return [value('CFBundleDisplayName'), value('CFBundleName')].find(usable);
}

export function appDisplayName(appDir: string, packageName: string): string {
  for (const read of [androidLabel, iosName]) {
    try {
      const name = read(appDir);
      if (usable(name)) return name.trim().replace(/\s+/g, ' ');
    } catch {
      // A platform file that doesn't parse names nothing; the scan reports it.
    }
  }
  return packageName;
}
