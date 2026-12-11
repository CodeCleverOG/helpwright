import 'package:flutter/material.dart';

import '../studio_shell.dart';

class InboxPage extends StatelessWidget {
  const InboxPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: ElevatedButton(
        onPressed: () => Navigator.of(
          context,
        ).push(MaterialPageRoute<void>(builder: (_) => const StudioShell())),
        child: const Text('Open studio'),
      ),
    );
  }
}
