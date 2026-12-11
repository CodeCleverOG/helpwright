import 'package:flutter/services.dart';

/// Hands the text to native code: what happens next can't be seen.
abstract final class FancyShare {
  static const _channel = MethodChannel('fancy_ui/share');

  static Future<void> share(String text) =>
      _channel.invokeMethod<void>('share', text);
}
