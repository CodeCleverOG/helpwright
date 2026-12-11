import 'package:flutter/foundation.dart';

/// What the router shows. Taps change it; the router rebuilds its pages.
class AppState extends ChangeNotifier {
  bool _ready = false;
  bool _cart = false;
  bool _welcome = false;
  bool _seenWelcome = false;
  String? _picked;

  bool get ready => _ready;
  bool get showCart => _cart;
  bool get showWelcome => _welcome;
  bool get seenWelcome => _seenWelcome;
  String? get picked => _picked;

  Future<void> load() async {
    _seenWelcome = await _readSeen();
    _ready = true;
    notifyListeners();
  }

  Future<bool> _readSeen() async => false;

  void openCart(bool open) {
    _cart = open;
    notifyListeners();
  }

  void openWelcome(bool open) {
    _welcome = open;
    notifyListeners();
  }

  void finishWelcome() {
    _welcome = false;
    _seenWelcome = true;
    notifyListeners();
  }

  void pick(String? name) {
    _picked = name;
    notifyListeners();
  }

  void closeAll() {
    _cart = false;
    _picked = null;
    notifyListeners();
  }
}
