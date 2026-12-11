import 'package:flutter/material.dart';

/// Used nowhere: a widget no screen reaches ("not covered").
class LegacyBadge extends StatelessWidget {
  const LegacyBadge({super.key});

  @override
  Widget build(BuildContext context) =>
      ActionChip(label: const Text('Legacy'), onPressed: () {});
}
