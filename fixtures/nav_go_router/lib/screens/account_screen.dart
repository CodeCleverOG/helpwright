import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: Center(
        child: OutlinedButton(
          onPressed: () => context.go('/'),
          child: const Text('Sign out'),
        ),
      ),
    );
  }
}
