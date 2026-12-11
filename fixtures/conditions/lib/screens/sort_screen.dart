import 'package:flutter/material.dart';

import 'layout_screen.dart';
import 'login_screen.dart';
import 'upgrade_screen.dart';

enum SortOrder { newest, oldest }

/// One helper, a `switch` on its argument, called with a constant from each
/// button: each button gets only its own case. The same for a
/// `switch` expression whose result is where the button goes.
class SortScreen extends StatelessWidget {
  const SortScreen({super.key});

  void _sort(BuildContext context, SortOrder order) {
    switch (order) {
      case SortOrder.newest:
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Newest first')));
      case SortOrder.oldest:
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Oldest first')));
    }
  }

  void _open(BuildContext context, SortOrder order) {
    final page = switch (order) {
      SortOrder.newest => const UpgradeScreen(),
      SortOrder.oldest => const LoginScreen(),
    };
    Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));
  }

  List<String> _notes() => List.generate(3, (i) => 'Note $i');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sort')),
      body: Column(
        children: [
          TextButton(
            onPressed: () => _sort(context, SortOrder.newest),
            child: const Text('Newest'),
          ),
          TextButton(
            onPressed: () => _sort(context, SortOrder.oldest),
            child: const Text('Oldest'),
          ),
          TextButton(
            onPressed: () => _open(context, SortOrder.newest),
            child: const Text('Open newest'),
          ),
          TextButton(
            onPressed: () => _open(context, SortOrder.oldest),
            child: const Text('Open oldest'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (_) => LayoutScreen(notes: _notes()),
              ),
            ),
            child: const Text('Notes'),
          ),
        ],
      ),
    );
  }
}
