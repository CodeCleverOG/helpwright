import 'dart:io';

import 'package:helpwright_dart_helper/helpwright_dart_helper.dart';
import 'package:test/test.dart';

void main() {
  test('helperVersion matches pubspec.yaml', () {
    final pubspec = File('pubspec.yaml').readAsStringSync();
    final version = RegExp(
      r'^version: (.+)$',
      multiLine: true,
    ).firstMatch(pubspec)!.group(1);
    expect(helperVersion, version);
  });

  test('--version prints the version', () async {
    final out = StringBuffer(), err = StringBuffer();
    expect(await run(['--version'], out, err), 0);
    expect(out.toString(), 'helpwright_dart_helper $helperVersion\n');
    expect(err.toString(), isEmpty);
  });

  for (final args in [
    <String>[],
    ['--bogus'],
    ['--version', 'extra'],
    ['--stdio', '--version'],
  ]) {
    test('rejects $args with a usage error', () async {
      final out = StringBuffer(), err = StringBuffer();
      expect(await run(args, out, err), 64);
      expect(out.toString(), isEmpty);
      expect(err.toString(), contains('Usage:'));
    });
  }
}
