import 'package:animated_bottom_navigation_bar/animated_bottom_navigation_bar.dart';
import 'package:flutter/material.dart';

import 'pages/edit_page.dart';
import 'pages/export_page.dart';
import 'pages/preview_page.dart';

/// A package bar that draws each destination from its position: one
/// destination per page of the list its `activeIndex` picks.
class StudioShell extends StatefulWidget {
  const StudioShell({super.key});

  @override
  State<StudioShell> createState() => _StudioShellState();
}

class _StudioShellState extends State<StudioShell> {
  int _tab = 0;

  List<Widget> get _pages => [
    const EditPage(),
    const PreviewPage(),
    const ExportPage(),
  ];

  @override
  Widget build(BuildContext context) {
    final icons = [Icons.edit, Icons.play_arrow, Icons.ios_share];
    return Scaffold(
      body: _pages.elementAt(_tab),
      bottomNavigationBar: AnimatedBottomNavigationBar.builder(
        itemCount: icons.length,
        tabBuilder: (int index, bool isActive) => Icon(icons[index]),
        activeIndex: _tab,
        onTap: (index) => setState(() => _tab = index),
      ),
    );
  }
}
