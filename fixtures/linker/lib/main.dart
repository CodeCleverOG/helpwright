import 'package:flutter/material.dart';

import 'home_screen.dart';

void main() => runApp(const LinkerApp());

class LinkerApp extends StatelessWidget {
  const LinkerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(home: HomeScreen());
  }
}
