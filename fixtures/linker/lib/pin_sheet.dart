import 'package:flutter/material.dart';

/// A sheet shown by a plain class's method (`WaypointBottomSheet(…).show()`).
class PinSheet {
  PinSheet(this.context);

  final BuildContext context;

  void show() {
    showModalBottomSheet<void>(
      context: context,
      builder: (_) => const Text('Pinned to the top'),
    );
  }
}
