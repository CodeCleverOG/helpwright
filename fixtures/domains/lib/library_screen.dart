import 'package:flutter/material.dart';

import 'pages.dart';

/// Menus built from lists of maps. Each item's `onTap`, `path` or `page` entry is what its
/// tile does, and its `title` entry is the tile's label.
class LibraryController {
  /// Never written after this, so the list is what the tiles show.
  List items = [
    {
      'icon': Icons.download,
      'title': 'Downloads',
      'onTap': (BuildContext context) => ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Coming soon'))),
    },
    {
      'icon': Icons.history,
      'title': 'History',
      'onTap': (BuildContext context) =>
          Navigator.pushNamed(context, '/history'),
    },
  ];

  /// An entry's count changes when it is read; its path and title do not.
  final List<Map<String, dynamic>> notices = [
    {'title': 'Replies', 'path': '/replies', 'count': 0},
    {'title': 'Likes', 'path': '/likes', 'count': 0},
  ];
}

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({super.key});

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
  final LibraryController _controller = LibraryController();

  @override
  Widget build(BuildContext context) {
    final onClose = ModalRoute.of(context)?.settings.arguments as VoidCallback?;
    final shortcuts = [
      {'label': 'Saved', 'page': const SavedPage()},
    ];
    return Scaffold(
      appBar: AppBar(
        title: const Text('Library'),
        actions: [
          // A function the opener handed over: known only at runtime.
          IconButton(
            icon: const Icon(Icons.close),
            onPressed: () => onClose!(),
          ),
        ],
      ),
      body: Column(
        children: [
          for (var i in _controller.items)
            ListTile(
              leading: Icon(i['icon']),
              title: Text(i['title']),
              onTap: () => i['onTap'](context),
            ),
          ..._controller.notices.map((element) {
            return InkWell(
              onTap: () {
                Navigator.pushNamed(context, element['path']);
                if (element['count'] > 0) element['count'] = 0;
              },
              child: Badge(
                isLabelVisible: element['count'] > 0,
                child: Text(element['title']),
              ),
            );
          }),
          for (final s in shortcuts)
            TextButton(
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute<void>(builder: (_) => s['page'] as Widget),
              ),
              child: Text(s['label'] as String),
            ),
        ],
      ),
    );
  }
}
