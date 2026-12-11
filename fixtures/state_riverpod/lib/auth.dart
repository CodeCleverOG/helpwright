import 'package:flutter_riverpod/flutter_riverpod.dart';

enum AuthState { signedOut, signedIn }

class AuthNotifier extends Notifier<AuthState> {
  @override
  AuthState build() => AuthState.signedOut;

  void signIn() => state = AuthState.signedIn;

  void signOut() => state = AuthState.signedOut;
}

final authProvider = NotifierProvider<AuthNotifier, AuthState>(
  AuthNotifier.new,
);

class VisitsNotifier extends Notifier<int> {
  @override
  int build() => 0;

  void increment() => state++;
}

final visitsProvider = NotifierProvider<VisitsNotifier, int>(
  VisitsNotifier.new,
);
