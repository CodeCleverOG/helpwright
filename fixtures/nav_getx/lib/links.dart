import 'dart:async';

import 'package:get/get.dart';

/// Links the app is opened with (a stand-in for a deep-link package's stream).
final incomingLinks = StreamController<Uri>.broadcast();

/// Started from `main`, not from a screen: where a link leads is an app event.
class LinkHandler {
  static void start() {
    incomingLinks.stream.listen((link) {
      if (link.path == '/promo') Get.toNamed<void>('/promo');
    });
  }
}
