import 'package:flutter/material.dart';

/// Reached only through the router's redirect, never by a tap.
class SignInScreen extends StatelessWidget {
  const SignInScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Sign in')));
  }
}
