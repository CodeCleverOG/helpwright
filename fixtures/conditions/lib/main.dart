import 'package:flutter/material.dart';

import 'screens/home_screen.dart';
import 'screens/login_screen.dart';
import 'state.dart';

void main() => runApp(const GatedApp());

class GatedApp extends StatelessWidget {
  const GatedApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: auth,
      builder: (context, _) => MaterialApp(
        home: auth.isSignedIn ? const HomeScreen() : const LoginScreen(),
      ),
    );
  }
}
