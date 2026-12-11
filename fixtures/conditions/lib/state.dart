import 'package:flutter/foundation.dart';

class AuthState extends ChangeNotifier {
  bool isSignedIn = false;

  void signIn() {
    isSignedIn = true;
    notifyListeners();
  }
}

class UserState {
  bool isPremium = false;
  bool betaEnabled = false;
}

final auth = AuthState();
final user = UserState();
