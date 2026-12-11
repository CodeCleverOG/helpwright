import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'auth.dart';
import 'favorites.dart';
import 'login_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  @override
  Widget build(BuildContext context) {
    ref.listen(authProvider, (previous, next) {
      if (next == AuthState.signedOut) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute<void>(builder: (context) => const LoginScreen()),
        );
      }
    });
    return Scaffold(
      appBar: AppBar(
        title: const Text('Home'),
        actions: [
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout),
            onPressed: () => ref.read(authProvider.notifier).signOut(),
          ),
        ],
      ),
      body: Column(
        children: [
          ElevatedButton(
            onPressed: () => ref.read(visitsProvider.notifier).increment(),
            child: const Text('Count visit'),
          ),
          ElevatedButton(
            onPressed: () => ref.read(favoritesProvider.notifier).add('home'),
            child: const Text('Save to favorites'),
          ),
        ],
      ),
    );
  }
}
