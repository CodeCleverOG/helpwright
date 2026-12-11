import 'package:flutter/widgets.dart';

/// Hand-written texts: a constant map behind getters, looked up by key.
class AppStrings {
  static AppStrings of(BuildContext context) =>
      Localizations.of<AppStrings>(context, AppStrings) ?? AppStrings();

  static const _values = <String, String>{
    'save': 'Save trip',
    'saved': 'Trip saved',
  };

  static String _get(String key) => _values[key] ?? '[$key]';

  String get save => _get('save');
  String get saved => _get('saved');
  String get title => 'Trips';

  /// Not in the map: the fallback is a runtime text.
  String get missing => _get('missing');
}
