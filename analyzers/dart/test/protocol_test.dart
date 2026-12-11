import 'dart:convert';
import 'dart:io';

import 'package:helpwright_dart_helper/src/glob.dart';
import 'package:helpwright_dart_helper/src/symbols.dart';
import 'package:test/test.dart';

import 'temp_project.dart';

String request(Object? id, String method, [Object? params = const {}]) =>
    jsonEncode({
      'jsonrpc': '2.0',
      'id': id,
      'method': method,
      'params': params,
    });

Map<String, Object?> errorOf(Object? response) =>
    (response as Map)['error'] as Map<String, Object?>;

void main() {
  group('JSON-RPC', () {
    test(
      'rejects bad messages with the right codes and keeps serving',
      () async {
        final out = await serve([
          'not json',
          '[]',
          '{"jsonrpc":"1.0","id":1,"method":"files"}',
          '{"jsonrpc":"2.0","id":2}',
          '{"jsonrpc":"2.0","id":3,"method":"files","params":[]}',
          request(4, 'bogus'),
          request(5, 'files'),
          '',
          request(6, 'shutdown'),
          request(7, 'files'), // after shutdown: never answered
        ]);
        expect(out, hasLength(8));
        expect(errorOf(out[0])['code'], -32700);
        expect((out[0] as Map)['id'], isNull);
        expect(errorOf(out[1])['code'], -32600);
        expect(errorOf(out[2])['code'], -32600);
        expect(errorOf(out[3])['code'], -32600);
        expect((out[3] as Map)['id'], 2);
        expect(errorOf(out[4])['code'], -32602);
        expect(errorOf(out[5])['code'], -32601);
        expect(errorOf(out[6])['code'], -32001); // not initialized
        expect(out[6], containsPair('id', 5));
        expect(out.last, {'jsonrpc': '2.0', 'id': 6, 'result': null});
      },
    );

    test('answers a batch with an array, in order', () async {
      final dir = tempProject({'lib/main.dart': 'void main() {}\n'});
      final out = await serve([
        '[${request('a', 'initialize', {'protocol_version': 0, 'root': dir.path, 'sdk_path': null, 'exclude': <String>[]})},${request('b', 'files')}]',
      ]);
      final batch = out.single as List;
      expect([for (final r in batch) (r as Map)['id']], ['a', 'b']);
      expect(((batch[1] as Map)['result'] as Map)['files'], ['lib/main.dart']);
    });

    test('checks initialize params', () async {
      final dir = tempProject({'lib/main.dart': ''});
      Future<Object?> init(Map<String, Object?> params) async =>
          (await serve([request(1, 'initialize', params)])).single;
      final ok = {
        'protocol_version': 0,
        'root': dir.path,
        'sdk_path': null,
        'exclude': <String>[],
      };
      expect(
        errorOf(await init({...ok, 'protocol_version': 1}))['code'],
        -32602,
      );
      expect(
        errorOf(
          await init({...ok, 'root': Directory.systemTemp.path}),
        )['message'],
        contains('No pubspec.yaml'),
      );
      expect(
        errorOf(await init({...ok, 'sdk_path': '/no/such/sdk'}))['code'],
        -32602,
      );
      expect(
        errorOf(await init({...ok, 'extra': 1}))['message'],
        contains('extra'),
      );
      expect(errorOf(await init({...ok}..remove('sdk_path')))['code'], -32602);
      expect(
        errorOf(
          await init({
            ...ok,
            'exclude': [1],
          }),
        )['code'],
        -32602,
      );
      final twice = await serve([
        request(1, 'initialize', ok),
        request(2, 'initialize', ok),
      ]);
      expect(errorOf(twice.last)['code'], -32600);
    });
  });

  group('globs', () {
    // The same cases are checked against Node's path.matchesGlob in the CLI tests.
    final cases =
        jsonDecode(File('test/glob_cases.json').readAsStringSync()) as List;
    for (final c in cases.cast<Map<String, Object?>>()) {
      test('${c['glob']} vs ${c['path']}', () {
        expect(
          Glob(c['glob']! as String).matches(c['path']! as String),
          c['matches'],
        );
      });
    }

    test('a path is excluded when one of its folders matches', () {
      expect(isExcluded('lib/debug/a.dart', [Glob('lib/debug')]), isTrue);
      expect(isExcluded('lib/debugger/a.dart', [Glob('lib/debug')]), isFalse);
      expect(isExcluded('lib/a.dart', []), isFalse);
    });
  });

  group('names', () {
    test('parses handles and symbol ids', () {
      expect(parseName('package:a/b.dart#C.m'), (
        scope: 'package:a/b.dart',
        container: 'C',
        member: 'm',
      ));
      expect(parseName('dart:core#String'), (
        scope: 'dart:core',
        container: 'String',
        member: null,
      ));
      for (final bad in ['', '#C', 'a#', 'a#C.m.x', 'a#1x', 'a#C.']) {
        expect(parseName(bad), isNull, reason: bad);
      }
    });

    test('packageOf uses the declaring package', () {
      expect(
        packageOf(Uri.parse('package:flutter/src/x.dart'), 'app'),
        'flutter',
      );
      expect(packageOf(Uri.parse('dart:core'), 'app'), 'dart:core');
      expect(packageOf(Uri.parse('file:///x/test/a.dart'), 'app'), 'app');
    });
  });
}
