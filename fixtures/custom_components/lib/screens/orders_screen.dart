import 'package:flutter/material.dart';

/// `refunds_screen.dart` declares its own `PageHeader`, `_Card` and `_Details`
///: each screen shows its own file's classes.
class OrdersScreen extends StatelessWidget {
  const OrdersScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Orders')),
      body: Column(
        children: [
          const PageHeader(text: 'Your orders'),
          _Card(
            onTrack: () => showDialog<void>(
              context: context,
              builder: (context) => const _Details(),
            ),
          ),
        ],
      ),
    );
  }
}

class PageHeader extends StatelessWidget {
  const PageHeader({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => Text(text);
}

class _Card extends StatelessWidget {
  const _Card({required this.onTrack});

  final VoidCallback onTrack;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: TextButton(onPressed: onTrack, child: const Text('Track order')),
    );
  }
}

class _Details extends StatelessWidget {
  const _Details();

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Order details'),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Close'),
        ),
      ],
    );
  }
}
