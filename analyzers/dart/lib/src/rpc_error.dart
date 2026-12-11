/// JSON-RPC errors, with the codes from `packages/core/src/schemas/protocol.ts`.
library;

final class RpcError implements Exception {
  RpcError(this.code, this.message);
  RpcError.invalidParams(this.message) : code = invalidParamsCode;
  RpcError.internal(this.message) : code = internalError;

  static const parseError = -32700;
  static const invalidRequest = -32600;
  static const methodNotFound = -32601;
  static const invalidParamsCode = -32602;
  static const internalError = -32603;
  static const notInitialized = -32001;
  static const unknownDecl = -32002;
  static const unknownFile = -32003;

  final int code;
  final String message;

  @override
  String toString() => 'RpcError($code): $message';
}
