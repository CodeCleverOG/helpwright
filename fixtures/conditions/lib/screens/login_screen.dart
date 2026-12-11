import 'package:flutter/material.dart';

import '../state.dart';

class LoginScreen extends StatelessWidget {
  const LoginScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Welcome')),
      body: Center(
        child: ElevatedButton(
          onPressed: auth.signIn,
          child: const Text('Sign in'),
        ),
      ),
    );
  }
}
