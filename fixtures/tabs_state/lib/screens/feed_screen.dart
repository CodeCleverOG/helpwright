import 'package:flutter/material.dart';

/// Sort orders with their own labels: one button per value.
enum SortOrder {
  newest('Newest first'),
  popular('Most popular');

  const SortOrder(this.label);

  final String label;
}

class FeedScreen extends StatelessWidget {
  const FeedScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Feed')),
      body: Column(
        children: [
          for (final order in SortOrder.values)
            TextButton(
              onPressed: () => ScaffoldMessenger.of(
                context,
              ).showSnackBar(SnackBar(content: Text('Sorted: ${order.label}'))),
              child: Text(order.label),
            ),
        ],
      ),
    );
  }
}
