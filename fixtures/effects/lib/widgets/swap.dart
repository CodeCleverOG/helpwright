import 'package:flutter/material.dart';

/// Keeps its child in state: what it shows is what `initState` set.
class Swap extends StatefulWidget {
  const Swap({super.key, required this.child});

  final Widget child;

  @override
  State<Swap> createState() => _SwapState();
}

class _SwapState extends State<Swap> {
  late Widget _child;

  @override
  void initState() {
    super.initState();
    _child = widget.child;
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 200),
      child: _child,
    );
  }
}
