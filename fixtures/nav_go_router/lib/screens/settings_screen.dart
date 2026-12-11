import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        children: [
          ListTile(
            title: const Text('Account'),
            onTap: () => context.push('/settings/account'),
          ),
          // A route known only at runtime: it may open any route,
          // so every registered screen keeps its route as a place.
          ListTile(
            title: const Text('Return'),
            onTap: () => context.go(
              GoRouterState.of(context).uri.queryParameters['from']!,
            ),
          ),
        ],
      ),
    );
  }
}
