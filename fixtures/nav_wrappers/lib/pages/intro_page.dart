import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class IntroPage extends StatelessWidget {
  const IntroPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Text('How it works'),
        FilledButton(
          onPressed: () => context.go('/'),
          child: const Text('Get started'),
        ),
      ],
    );
  }
}
