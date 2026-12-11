import 'package:flutter/material.dart';

/// The app's own slider: its numbers come from the caller; it starts at 0.25.
class LimitSlider extends StatelessWidget {
  const LimitSlider({
    super.key,
    required this.min,
    required this.max,
    required this.onChanged,
  });

  final double min;
  final double max;
  final ValueChanged<double>? onChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Text('Daily limit'),
        Slider.adaptive(value: 0.25, min: min, max: max, onChanged: onChanged),
      ],
    );
  }
}
