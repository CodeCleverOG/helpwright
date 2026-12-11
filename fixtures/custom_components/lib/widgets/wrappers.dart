import 'package:flutter/material.dart';

/// A wrapper call: the widget it is called on is still on the screen.
extension Padded on Widget {
  Widget padded() => Padding(padding: const EdgeInsets.all(8), child: this);
}

/// A function that builds UI from its arguments.
Widget linkRow(String label, VoidCallback onTap) {
  return ListTile(title: Text(label), onTap: onTap);
}
