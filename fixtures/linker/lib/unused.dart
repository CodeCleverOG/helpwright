import 'package:flutter/material.dart';

/// A dialog nothing calls. It stays a gap.
void showNobody(BuildContext context) {
  showDialog<void>(
    context: context,
    builder: (_) => const AlertDialog(title: Text('Nobody sees this')),
  );
}
