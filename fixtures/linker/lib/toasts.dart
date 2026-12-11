import 'package:flutter/material.dart';

/// The text is handed on by one branch (`isTrimmed ? _trim(m) : m`).
void showErrorToast(
  BuildContext context,
  String message, {
  bool isTrimmed = true,
}) {
  final text = isTrimmed ? _trim(message) : message;
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
}

String _trim(String message) => message.trim();
