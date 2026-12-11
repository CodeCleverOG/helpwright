// The shape `dart run easy_localization:generate` writes (kept as a plain file here:
// fixtures ignore *.g.dart).

// ignore_for_file: prefer_single_quotes, constant_identifier_names

import 'dart:ui';

import 'package:easy_localization/easy_localization.dart' show AssetLoader;

class CodegenLoader extends AssetLoader {
  const CodegenLoader();

  @override
  Future<Map<String, dynamic>?> load(String path, Locale locale) {
    return Future.value(mapLocales[locale.toString()]);
  }

  static const Map<String, dynamic> _de = {
    "book": "Buchen",
    "trips": {"share": "Teilen"},
  };
  static const Map<String, dynamic> _en = {
    "book": "Book",
    "trips": {"share": "Share"},
  };
  static const Map<String, Map<String, dynamic>> mapLocales = {
    "de": _de,
    "en": _en,
  };
}
