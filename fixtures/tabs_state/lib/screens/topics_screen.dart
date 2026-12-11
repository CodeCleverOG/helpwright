import 'package:flutter/material.dart';

const _topics = ['World', 'Science'];

/// A constant list mapped to tiles: one tile per topic. The names a user
/// typed are only known at runtime: one tile, its label a runtime value.
class TopicsScreen extends StatefulWidget {
  const TopicsScreen({super.key});

  @override
  State<TopicsScreen> createState() => _TopicsScreenState();
}

class _TopicsScreenState extends State<TopicsScreen> {
  final List<String> _followed = [];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Topics')),
      body: ListView(
        children: [
          ..._topics.map(
            (t) => ListTile(
              title: Text(t),
              onTap: () => setState(() => _followed.add(t)),
            ),
          ),
          for (final name in _followed)
            ListTile(
              title: Text(name),
              onTap: () => setState(() => _followed.remove(name)),
            ),
        ],
      ),
    );
  }
}
