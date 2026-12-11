import 'dart:convert';
import 'dart:io';

import 'package:helpwright_dart_helper/src/api.dart';
import 'package:helpwright_dart_helper/src/server.dart';
import 'package:path/path.dart' as p;

/// A pure Dart package in a temp folder, resolved without `pub get` (it has
/// no dependencies). The normalizer only looks for `build` and
/// `createState` by name, so plain Dart classes stand in for widgets.
Directory tempProject(Map<String, String> files, {String name = 'demo'}) {
  final dir = Directory.systemTemp.createTempSync('helpwright_helper_');
  File(p.join(dir.path, 'pubspec.yaml'))
    ..createSync(recursive: true)
    ..writeAsStringSync('name: $name\nenvironment:\n  sdk: ^3.11.0\n');
  File(p.join(dir.path, '.dart_tool', 'package_config.json'))
    ..createSync(recursive: true)
    ..writeAsStringSync(
      jsonEncode({
        'configVersion': 2,
        'packages': [
          {
            'name': name,
            'rootUri': '../',
            'packageUri': 'lib/',
            'languageVersion': '3.11',
          },
        ],
      }),
    );
  for (final MapEntry(:key, :value) in files.entries) {
    File(p.join(dir.path, key))
      ..createSync(recursive: true)
      ..writeAsStringSync(value);
  }
  return dir;
}

/// Calls the API directly, as the server would, returning plain JSON.
final class Client {
  Client._(this.api);
  final Api api;

  static Future<Client> open(
    Directory dir, {
    List<String> exclude = const [],
  }) async {
    final c = Client._(Api('test'));
    await c.call('initialize', {
      'protocol_version': 0,
      'root': dir.path,
      'sdk_path': null,
      'exclude': exclude,
    });
    return c;
  }

  /// The JSON result (round-tripped, so it is what the wire carries),
  /// without the spans of text values (`literal`, `template`, `const`), which
  /// only the tests about them look at: they use [raw].
  Future<Object?> call(
    String method, [
    Map<String, Object?> params = const {},
  ]) async => withoutTextSpans(await raw(method, params));

  /// The JSON result exactly as the wire carries it.
  Future<Object?> raw(
    String method, [
    Map<String, Object?> params = const {},
  ]) async => jsonDecode(jsonEncode(await api.call(method, params)));

  Future<Map<String, Object?>> tree(String file, String name) async {
    final result =
        await call('uiTree', {'decl': 'package:demo/$file#$name'}) as Map;
    return result['tree'] as Map<String, Object?>;
  }

  Future<List<Object?>> calls(String handle) async =>
      (await call('calls', {'closure': handle}) as Map)['calls']
          as List<Object?>;
}

/// [json] without the `span` of `literal`, `template` and `const` nodes and
/// of conditions (`op`).
Object? withoutTextSpans(Object? json) => switch (json) {
  final List<Object?> l => [for (final v in l) withoutTextSpans(v)],
  final Map<String, Object?> m => {
    for (final MapEntry(:key, :value) in m.entries)
      if (!(key == 'span' &&
          (m.containsKey('op') ||
              const {'literal', 'template', 'const'}.contains(m['t']))))
        key: withoutTextSpans(value),
  },
  _ => json,
};

/// Sends lines through a server and returns its output lines.
Future<List<Object?>> serve(List<String> lines) async {
  final out = StringBuffer(), log = StringBuffer();
  await Server(Api('test'), out, log).serve(Stream.fromIterable(lines));
  return [
    for (final l in const LineSplitter().convert(out.toString())) jsonDecode(l),
  ];
}
