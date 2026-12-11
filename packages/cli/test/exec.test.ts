import { describe, expect, it } from 'vitest';
import { helperFile } from '../src/dart/helper.ts';
import { spawnCommand, toolFile } from '../src/exec.ts';

describe('starting programs on each platform', () => {
  it("names Flutter's tools and the helper as each platform has them", () => {
    expect(toolFile('flutter', 'darwin')).toBe('flutter');
    expect(toolFile('dart', 'linux')).toBe('dart');
    expect(toolFile('flutter', 'win32')).toBe('flutter.bat');
    expect(helperFile('darwin')).toBe('helpwright_dart_helper');
    expect(helperFile('win32')).toBe('helpwright_dart_helper.exe');
  });

  it('starts programs without a shell, but for batch files on Windows', () => {
    expect(spawnCommand('/sdk/bin/flutter', ['pub', 'get'], 'darwin')).toEqual({
      command: '/sdk/bin/flutter',
      args: ['pub', 'get'],
      shell: false,
    });
    expect(spawnCommand('C:\\h\\helpwright_dart_helper.exe', ['--stdio'], 'win32').shell).toBe(
      false,
    );
    expect(
      spawnCommand(
        'C:\\Program Files\\flutter\\bin\\dart.bat',
        ['run', 'build_runner', 'build', '--delete-conflicting-outputs'],
        'win32',
      ),
    ).toEqual({
      command: '"C:\\Program Files\\flutter\\bin\\dart.bat"',
      args: ['run', 'build_runner', 'build', '--delete-conflicting-outputs'],
      shell: true,
    });
  });

  it('quotes a Windows argument with spaces and refuses what cmd.exe would read as its own', () => {
    expect(spawnCommand('C:\\f\\flutter.CMD', ['a b'], 'win32').args).toEqual(['"a b"']);
    expect(() => spawnCommand('C:\\f\\flutter.bat', ['a&b'], 'win32')).toThrow(/Can't pass/);
    expect(() => spawnCommand('C:\\f\\flutter.bat', ['50%'], 'win32')).toThrow(/Can't pass/);
  });
});
