import 'package:flutter/material.dart';

import 'auth_dialog.dart';
import 'dialogs.dart';
import 'pin_sheet.dart';
import 'toasts.dart';

/// Each button is a shape the linker records.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Home')),
      body: Column(
        children: [
          TextButton(
            onPressed: () => PinSheet(context).show(),
            child: const Text('Pin'),
          ),
          TextButton(
            onPressed: () => AuthDialog(context: context),
            child: const Text('Login'),
          ),
          TextButton(
            onPressed: () => showCustomDialog(
              context,
              heading: 'Leave?',
              bodyText: 'Your draft will be lost',
              firstButtonText: 'Leave',
            ),
            child: const Text('Leave'),
          ),
          TextButton(
            onPressed: () => showCustomDialog(
              context,
              heading: 'Delete account?',
              bodyText: 'This cannot be undone',
              firstButtonText: 'Delete',
            ),
            child: const Text('Delete'),
          ),
          TextButton(
            onPressed: () => confirm(context, title: Words.archiveTitle),
            child: const Text('Archive'),
          ),
          TextButton(
            onPressed: () => confirm(context, title: Words.clearTitle),
            child: const Text('Clear'),
          ),
          TextButton(
            onPressed: () {
              try {
                throw StateError('failed');
              } catch (_) {
                showErrorToast(context, 'Could not save');
              }
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }
}
