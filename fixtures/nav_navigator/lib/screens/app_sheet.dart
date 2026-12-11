import 'package:flutter/material.dart';

/// The app's own way to open a sheet: each caller passes what the sheet shows.
Future<T?> showAppSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
}) {
  return showModalBottomSheet<T>(
    context: context,
    builder: (sheetContext) =>
        SafeArea(child: Material(child: builder(sheetContext))),
  );
}

class RateSheet extends StatelessWidget {
  const RateSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: () => Navigator.pop(context),
      child: const Text('Send rating'),
    );
  }
}

class HelpSheet extends StatelessWidget {
  const HelpSheet({super.key});

  @override
  Widget build(BuildContext context) => const Text('Ask us anything');
}
