import 'package:flutter/material.dart';

/// A list shown on several pages: a component, never a screen of its own.
class TipList extends StatelessWidget {
  const TipList({super.key, required this.tips});

  final List<String> tips;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final tip in tips) Text(tip),
        TextButton(
          onPressed: () => Navigator.of(context).maybePop(),
          child: const Text('Got it'),
        ),
      ],
    );
  }
}
