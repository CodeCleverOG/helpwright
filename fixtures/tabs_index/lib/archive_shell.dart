import 'package:animated_bottom_navigation_bar/animated_bottom_navigation_bar.dart';
import 'package:flutter/material.dart';

import 'pages/export_page.dart';
import 'pages/preview_page.dart';

/// The same bar, but it shows another field than the one that picks the
/// page: Helpwright can't pair them, so the pages stay part of this screen.
class ArchiveShell extends StatefulWidget {
  const ArchiveShell({super.key});

  @override
  State<ArchiveShell> createState() => _ArchiveShellState();
}

class _ArchiveShellState extends State<ArchiveShell> {
  int _page = 0;
  int _highlight = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: [const PreviewPage(), const ExportPage()].elementAt(_page),
      bottomNavigationBar: AnimatedBottomNavigationBar.builder(
        itemCount: 2,
        tabBuilder: (int index, bool isActive) => const Icon(Icons.archive),
        activeIndex: _highlight,
        onTap: (index) => setState(() => _highlight = index),
      ),
    );
  }
}
