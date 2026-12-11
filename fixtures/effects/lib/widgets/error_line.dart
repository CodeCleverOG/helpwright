import 'package:flutter/material.dart';

/// Shows an error text, or nothing.
class ErrorLine extends StatelessWidget {
  const ErrorLine({super.key, required this.message});

  final String? message;

  @override
  Widget build(BuildContext context) {
    final text = message;
    if (text == null) return const SizedBox.shrink();
    return Text(text, style: const TextStyle(color: Colors.red));
  }
}
