import 'package:flutter/material.dart';

/// A dialog helper that reaches showDialog through several functions.
abstract final class FancyDialog {
  static void confirm(
    BuildContext context, {
    required String title,
    bool danger = false,
  }) {
    _log(3);
    if (danger) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Careful')));
    }
    _present(context, title);
  }

  static void _present(BuildContext context, String title) {
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('OK'),
          ),
        ],
      ),
    );
  }

  /// Calls itself: following it must stop.
  static void _log(int depth) {
    if (depth > 0) _log(depth - 1);
  }
}
