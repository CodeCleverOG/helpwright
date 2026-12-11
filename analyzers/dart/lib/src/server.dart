/// JSON-RPC 2.0 over stdio, one message per line (protocol.ts). Requests are
/// answered in order; a JSON array is a batch and gets an array back.
/// Logs go to stderr only: with `HELPWRIGHT_DEBUG` set, one timing line per
/// request and a summary per method at the end.
library;

import 'dart:async';
import 'dart:convert';

import 'api.dart';
import 'rpc_error.dart';

final class Server {
  Server(this._api, this._out, this._log, {this.debug = false});

  final Api _api;
  final StringSink _out;
  final StringSink _log;
  final bool debug;
  final _timings = <String, (int, Duration)>{};
  var _stopped = false;

  /// Serves until `shutdown` or the end of [lines].
  Future<void> serve(Stream<String> lines) async {
    await for (final line in lines) {
      if (line.trim().isEmpty) continue;
      final response = await handleLine(line);
      if (response != null) _out.writeln(response);
      if (_stopped) break;
    }
    if (debug) _summary();
  }

  /// The response text for one line, or null for nothing to send.
  Future<String?> handleLine(String line) async {
    final Object? message;
    try {
      message = jsonDecode(line);
    } on FormatException catch (e) {
      return jsonEncode(
        _error(null, RpcError.parseError, 'Invalid JSON: ${e.message}'),
      );
    }
    if (message is List) {
      if (message.isEmpty) {
        return jsonEncode(
          _error(null, RpcError.invalidRequest, 'Empty batch.'),
        );
      }
      final responses = [for (final m in message) _encodable(await _handle(m))];
      return jsonEncode(responses);
    }
    return jsonEncode(_encodable(await _handle(message)));
  }

  /// [response], or an internal error when it can't be written as JSON, so
  /// one bad result never stops the helper.
  Map<String, Object?> _encodable(Map<String, Object?> response) {
    try {
      jsonEncode(response);
      return response;
    } on JsonUnsupportedObjectError catch (e) {
      _log.writeln('helpwright_dart_helper: unencodable result: $e');
      return _error(
        response['id'],
        RpcError.internalError,
        'The result could not be written as JSON: ${e.unsupportedObject}',
      );
    }
  }

  Future<Map<String, Object?>> _handle(Object? message) async {
    if (message is! Map<String, Object?>) {
      return _error(
        null,
        RpcError.invalidRequest,
        'A request must be an object.',
      );
    }
    final id = message['id'];
    final validId = (id is int) || (id is String && id.isNotEmpty);
    final method = message['method'];
    final params = message['params'] ?? <String, Object?>{};
    if (message['jsonrpc'] != '2.0' || !validId || method is! String) {
      return _error(
        validId ? id : null,
        RpcError.invalidRequest,
        'Expected {"jsonrpc": "2.0", "id", "method", "params"}.',
      );
    }
    if (params is! Map<String, Object?>) {
      return _error(
        id,
        RpcError.invalidParamsCode,
        '"params" must be an object.',
      );
    }
    final watch = Stopwatch()..start();
    try {
      final result = await _api.call(method, params);
      if (method == 'shutdown') _stopped = true;
      return {'jsonrpc': '2.0', 'id': id, 'result': result};
    } on RpcError catch (e) {
      return _error(id, e.code, e.message);
    } catch (e, stack) {
      _log.writeln('helpwright_dart_helper: $method failed: $e\n$stack');
      return _error(id, RpcError.internalError, '$method failed: $e');
    } finally {
      _time(method, watch.elapsed);
    }
  }

  void _time(String method, Duration elapsed) {
    final (count, total) = _timings[method] ?? (0, Duration.zero);
    _timings[method] = (count + 1, total + elapsed);
    if (debug) {
      _log.writeln(
        '[helpwright_dart_helper] $method ${elapsed.inMilliseconds}ms',
      );
    }
  }

  void _summary() {
    final methods = _timings.keys.toList()..sort();
    for (final m in methods) {
      final (count, total) = _timings[m]!;
      _log.writeln(
        '[helpwright_dart_helper] total $m: $count × = ${total.inMilliseconds}ms',
      );
    }
  }

  static Map<String, Object?> _error(Object? id, int code, String message) => {
    'jsonrpc': '2.0',
    'id': id,
    'error': {'code': code, 'message': message},
  };
}
