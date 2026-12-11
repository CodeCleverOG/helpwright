import 'package:flutter/material.dart';

/// One dialog per call: the heading and the body are the call's.
Future<void> showCustomDialog(
  BuildContext context, {
  required String heading,
  required String bodyText,
  required String firstButtonText,
}) {
  return showDialog<void>(
    context: context,
    builder: (_) => AlertDialog(
      title: Text(heading),
      content: Text(bodyText),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(firstButtonText),
        ),
      ],
    ),
  );
}

/// The app's texts, read through getters (as generated translation classes do).
class Words {
  static String get archiveTitle => 'Archive this note?';
  static String get clearTitle => 'Clear the history?';
}

/// One dialog per call, though no call passes a string literal: each reads its own getter.
Future<bool?> confirm(BuildContext context, {required String title}) {
  return showDialog<bool>(
    context: context,
    builder: (_) => PopScope(
      child: AlertDialog(
        title: Text(title),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('OK'),
          ),
        ],
      ),
    ),
  );
}
