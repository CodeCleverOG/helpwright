import 'package:flutter/material.dart';

/// UI in functions nobody calls: still part of what the code can show.
void showGoodbye(BuildContext context, String name) {
  showDialog<void>(
    context: context,
    builder: (_) => AlertDialog(
      title: const Text('Goodbye'),
      content: Text('See you, $name'),
    ),
  );
}

Widget oldBanner() => const Text('Old banner');

/// The label is a parameter here. The words are at the call, which nothing reaches.
class AppField extends StatelessWidget {
  const AppField({super.key, required this.label, this.hint});

  final String label;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    return TextField(
      decoration: InputDecoration(labelText: label, hintText: hint),
    );
  }
}

Widget unusedForm() => const AppField(label: 'Name', hint: 'Your full name');
