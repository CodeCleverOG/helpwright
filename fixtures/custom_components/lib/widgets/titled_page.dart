import 'package:flutter/material.dart';

/// A layout screens configure: a component of each, not a screen of its own.
/// Its `trailing` widget is shown only when one is given (`?trailing`).
class TitledPage extends StatelessWidget {
  const TitledPage({super.key, required this.title, this.trailing});

  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title), actions: [?trailing]),
    );
  }
}
