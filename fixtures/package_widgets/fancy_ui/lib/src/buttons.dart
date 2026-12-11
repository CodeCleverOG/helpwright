import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// A button built on InkWell: the label and the tap are parameters.
class FancyButton extends StatelessWidget {
  const FancyButton({super.key, required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(padding: const EdgeInsets.all(12), child: Text(label)),
    );
  }
}

/// A button the app's helpwright.yaml describes: the rule wins over reading this code.
class PillButton extends StatelessWidget {
  const PillButton({super.key, required this.text, required this.onTap});

  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Chip(label: Text(text)),
    );
  }
}

/// A badge drawn by the platform: its text goes to native code, so its label is missing.
class NativeBadge extends StatelessWidget {
  const NativeBadge({super.key, required this.text, required this.onTap});

  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: SizedBox(
        height: 32,
        child: UiKitView(
          viewType: 'fancy-badge',
          creationParams: {'text': text},
          creationParamsCodec: const StandardMessageCodec(),
        ),
      ),
    );
  }
}

/// Takes a callback, but nothing taps it: not an action.
class FancyCard extends StatelessWidget {
  const FancyCard({super.key, required this.title, this.onLongShow});

  final String title;
  final VoidCallback? onLongShow;

  @override
  Widget build(BuildContext context) {
    return Card(child: Text(title));
  }
}
