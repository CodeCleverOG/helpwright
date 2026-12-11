import 'package:flutter/material.dart';

import 'cart_screen.dart';

final navigatorKey = GlobalKey<NavigatorState>();

class Session extends ChangeNotifier {
  bool signedIn = true;

  void signOut() {
    signedIn = false;
    notifyListeners();
  }
}

class Cart extends ChangeNotifier {
  final items = <String>[];

  void add(String item) {
    items.add(item);
    notifyListeners();
  }

  void open() {
    navigatorKey.currentState?.push(
      MaterialPageRoute<void>(builder: (context) => const CartScreen()),
    );
  }
}
