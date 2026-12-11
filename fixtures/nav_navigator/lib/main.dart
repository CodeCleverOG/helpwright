import 'package:flutter/material.dart';

import 'main_dev.dart' as dev;
import 'screens/home_screen.dart';
import 'screens/settings_screen.dart';
import 'screens/welcome_screen.dart';

void main() => dev.main();

class NotesApp extends StatelessWidget {
  const NotesApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Notes',
      initialRoute: '/',
      routes: {
        '/': (context) => const WelcomeScreen(),
        '/home': (context) => const HomeScreen(),
        '/settings': (context) => const SettingsScreen(),
      },
    );
  }
}
