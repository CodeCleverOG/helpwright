import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Text('Welcome home'),
        ElevatedButton(
          onPressed: () => context.go('/details'),
          child: const Text('Open details'),
        ),
        TextButton(
          onPressed: () => context.go('/intro'),
          child: const Text('Show intro'),
        ),
      ],
    );
  }
}
