import 'package:fancy_ui/fancy_ui.dart';
import 'package:flutter/material.dart';

class ComposeScreen extends StatelessWidget {
  const ComposeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return FancyGate(
      child: Scaffold(
        appBar: AppBar(title: const Text('Compose')),
        body: FilledButton(onPressed: () {}, child: const Text('Send')),
      ),
    );
  }
}
