import 'package:flutter/material.dart';

import 'screens/splash_screen.dart';

void main() => runApp(const EffectsApp());

class EffectsApp extends StatelessWidget {
  const EffectsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(home: SplashScreen());
  }
}
