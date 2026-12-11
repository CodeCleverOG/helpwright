import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';

import '../router.gr.dart';

@RoutePage()
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Home')),
      body: Column(
        children: [
          ElevatedButton(
            onPressed: () => context.router.push(const ProfileRoute()),
            child: const Text('Open profile'),
          ),
          ElevatedButton(
            onPressed: () => context.pushRoute(NoteRoute(id: 7)),
            child: const Text('Open note'),
          ),
          ElevatedButton(
            onPressed: () => context.router.push(const VaultRoute()),
            child: const Text('Open vault'),
          ),
          ElevatedButton(
            onPressed: () => context.router.push(const LibraryRoute()),
            child: const Text('Open library'),
          ),
        ],
      ),
    );
  }
}
