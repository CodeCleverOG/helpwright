import 'package:flutter/material.dart';

/// UI in a plain class: not a widget, its method shows a sheet.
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
