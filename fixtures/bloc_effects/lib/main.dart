import 'package:flutter/material.dart';

import 'login/login_screen.dart';

void main() => runApp(const BlocApp());

class BlocApp extends StatelessWidget {
  const BlocApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(home: const LoginPage());
  }
}
