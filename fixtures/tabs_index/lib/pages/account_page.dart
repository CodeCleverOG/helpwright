import 'package:flutter/material.dart';

import '../archive_shell.dart';

class AccountPage extends StatelessWidget {
  const AccountPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: TextButton(
        onPressed: () => Navigator.of(
          context,
        ).push(MaterialPageRoute<void>(builder: (_) => const ArchiveShell())),
        child: const Text('Archive'),
      ),
    );
  }
}
