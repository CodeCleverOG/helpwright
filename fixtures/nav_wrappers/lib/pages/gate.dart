import 'package:flutter/material.dart';

/// Shows a spinner until the app is ready, then what its opener hands in.
class Gate extends StatefulWidget {
  const Gate({super.key, required this.builder});

  final WidgetBuilder builder;

  @override
  State<Gate> createState() => _GateState();
}

class _GateState extends State<Gate> {
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    Future<void>.delayed(
      const Duration(seconds: 1),
      () => setState(() => _ready = true),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!_ready) return const Center(child: CircularProgressIndicator());
    return widget.builder(context);
  }
}
