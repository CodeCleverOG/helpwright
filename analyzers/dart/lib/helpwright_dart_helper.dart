/// Helpwright's Dart analyzer helper: answers the Code Query API
/// (`packages/core/src/schemas/protocol.ts`) over stdio.
library;

import 'dart:convert';
import 'dart:io';

import 'src/api.dart';
import 'src/server.dart';

export 'src/ncm.dart';

/// Must equal `version` in pubspec.yaml (checked by a test). The CLI
/// compares it with the helper version it expects.
const helperVersion = '0.1.0';

const _usage = 'Usage: helpwright_dart_helper --stdio | --version';

/// Runs the helper and returns its exit code. `--stdio` serves requests on
/// [input] (one JSON-RPC message per line) until `shutdown` or end of input.
Future<int> run(
  List<String> args,
  StringSink out,
  StringSink err, {
  Stream<List<int>>? input,
  Map<String, String> environment = const {},
}) async {
  if (args.length == 1 && args.single == '--version') {
    out.writeln('helpwright_dart_helper $helperVersion');
    return 0;
  }
  if (args.length == 1 && args.single == '--stdio') {
    final debug =
        (environment['HELPWRIGHT_DEBUG'] ?? '').isNotEmpty &&
        environment['HELPWRIGHT_DEBUG'] != '0';
    final server = Server(Api(helperVersion), out, err, debug: debug);
    await server.serve(
      (input ?? stdin).transform(utf8.decoder).transform(const LineSplitter()),
    );
    return 0;
  }
  err.writeln(_usage);
  return 64; // EX_USAGE
}
