import 'package:flutter/material.dart';

import 'home_shell.dart';

void main() => runApp(const IndexApp());

class IndexApp extends StatelessWidget {
  const IndexApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(home: HomeShell());
  }
}
