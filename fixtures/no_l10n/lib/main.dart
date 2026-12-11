import 'package:flutter/material.dart';

import 'screens/home_screen.dart';

void main() => runApp(const ProfileApp());

class ProfileApp extends StatelessWidget {
  const ProfileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(
      home: HomeScreen(name: 'Ana', email: 'ana@example.com'),
    );
  }
}
