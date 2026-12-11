import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class NewNoteScreen extends StatelessWidget {
  const NewNoteScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('New note')),
      body: Center(
        child: FilledButton(
          onPressed: () => context.pop(),
          child: const Text('Save'),
        ),
      ),
    );
  }
}
