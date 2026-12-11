import 'package:flutter/material.dart';

import 'tip_list.dart';

class DetailsPage extends StatelessWidget {
  const DetailsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Text('All the details'),
        const TipList(tips: ['Swipe to go back']),
        OutlinedButton(
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => const Scaffold(
                body: TipList(tips: ['Tap a note to open it']),
              ),
            ),
          ),
          child: const Text('More tips'),
        ),
      ],
    );
  }
}
