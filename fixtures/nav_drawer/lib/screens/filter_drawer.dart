import 'package:flutter/material.dart';

class FilterDrawer extends StatelessWidget {
  const FilterDrawer({super.key});

  @override
  Widget build(BuildContext context) {
    return Drawer(
      child: Column(
        children: [
          const Text('Filters'),
          CheckboxListTile(
            title: const Text('Unread only'),
            value: false,
            onChanged: (_) {},
          ),
          // Opens the other drawer of the screen this one slides over.
          TextButton(
            onPressed: () => Scaffold.of(context).openDrawer(),
            child: const Text('Folders'),
          ),
        ],
      ),
    );
  }
}
