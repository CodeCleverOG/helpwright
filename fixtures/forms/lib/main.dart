import 'package:flutter/material.dart';

import 'screens/sign_up_screen.dart';

void main() => runApp(const FormsApp());

class FormsApp extends StatelessWidget {
  const FormsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(home: SignUpScreen());
  }
}
