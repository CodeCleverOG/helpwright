import 'package:flutter/material.dart';

/// A choice the app describes as data: shown by [ChoiceRow].
class Choice {
  Choice({required this.id, required this.label});

  final String id;
  final String label;
}

/// One button per choice it is given; the label comes from each item.
class ChoiceRow extends StatelessWidget {
  const ChoiceRow({super.key, required this.choices, required this.onSelected});

  final List<Choice> choices;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      children: [
        for (final c in choices)
          TextButton(onPressed: () => onSelected(c.id), child: Text(c.label)),
      ],
    );
  }
}
