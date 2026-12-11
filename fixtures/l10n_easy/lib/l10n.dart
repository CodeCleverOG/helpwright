import 'package:easy_localization/easy_localization.dart';

/// The app's own translation calls: each is a translation of its key.
extension AppText on String {
  String get t => this.tr();
}

String translate(String key) => tr(key);
