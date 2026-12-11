import 'package:flutter/material.dart';

/// Handed a function by the shell that shows it.
class SearchPage extends StatefulWidget {
  const SearchPage({super.key, required this.onClear});

  final VoidCallback onClear;

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Text('Nothing found yet'),
        TextButton(
          onPressed: () => widget.onClear(),
          child: const Text('Clear'),
        ),
      ],
    );
  }
}
