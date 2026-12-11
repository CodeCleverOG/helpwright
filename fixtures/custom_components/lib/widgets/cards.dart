import 'package:flutter/material.dart';

/// A tappable card built on InkWell.
class TapCard extends StatelessWidget {
  const TapCard({super.key, required this.title, required this.onTap});

  final String title;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        onTap: onTap,
        child: Padding(padding: const EdgeInsets.all(16), child: Text(title)),
      ),
    );
  }
}

/// A card that only shows text: not an action.
class InfoCard extends StatelessWidget {
  const InfoCard({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(padding: const EdgeInsets.all(16), child: Text(text)),
    );
  }
}

/// A card that is a tap area only when it gets a handler: an action only where
/// the app passes one.
class OptionalTapCard extends StatelessWidget {
  const OptionalTapCard({super.key, required this.child, this.onTap});

  final Widget child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final content = Padding(padding: const EdgeInsets.all(16), child: child);
    if (onTap == null) return content;
    return InkWell(onTap: onTap, child: content);
  }
}
