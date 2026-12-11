import 'package:flutter/material.dart';

/// Hands the choice to a function it was given: the tap's effect is the
/// caller's, which Helpwright doesn't follow yet (a missing effect, flagged).
class ChoiceRow extends StatelessWidget {
  const ChoiceRow({super.key, required this.choices, required this.onSelected});

  final List<String> choices;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        for (final c in choices)
          TextButton(onPressed: () => onSelected(c), child: Text(c)),
      ],
    );
  }
}
