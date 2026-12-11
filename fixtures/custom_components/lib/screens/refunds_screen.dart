import 'package:flutter/material.dart';

/// Same class names as `orders_screen.dart`, different widgets.
class RefundsScreen extends StatelessWidget {
  const RefundsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Refunds')),
      body: Column(
        children: [
          const PageHeader(text: 'Your refunds'),
          _Card(
            onRequest: () => showDialog<void>(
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
  Widget build(BuildContext context) {
    return Row(
      children: [
        Text(text),
        TextButton(
          onPressed: () => ScaffoldMessenger.of(
            context,
          ).showSnackBar(const SnackBar(content: Text('Sorted by date'))),
          child: const Text('Sort'),
        ),
      ],
    );
  }
}

class _Card extends StatelessWidget {
  const _Card({required this.onRequest});

  final VoidCallback onRequest;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Column(
        children: [
          const Text('Refunds take five days'),
          ElevatedButton(
            onPressed: onRequest,
            child: const Text('Request refund'),
          ),
        ],
      ),
    );
  }
}

class _Details extends StatelessWidget {
  const _Details();

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Refund details'),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel refund'),
        ),
      ],
    );
  }
}
