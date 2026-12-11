import 'package:flutter/material.dart';

import 'screens/feed_screen.dart';
import 'screens/profile_screen.dart';
import 'screens/topics_screen.dart';
import 'widgets/app_bottom_nav.dart';

/// Switches pages by a state value: every page stays built, the one at
/// `_index` is shown. The bar is the app's own component, fed a data list.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  static const _pages = <Widget>[FeedScreen(), TopicsScreen(), ProfileScreen()];

  @override
  Widget build(BuildContext context) {
    final items = [
      NavItem(label: 'Feed', icon: Icons.home),
      NavItem(label: 'Topics', icon: Icons.tag),
      NavItem(label: 'Profile', icon: Icons.person),
    ];
    return Scaffold(
      body: Stack(
        children: [
          for (var i = 0; i < _pages.length; i++)
            Offstage(offstage: _index != i, child: _pages[i]),
        ],
      ),
      bottomNavigationBar: AppBottomNav(
        index: _index,
        items: items,
        onChanged: (i) => setState(() => _index = i),
      ),
    );
  }
}
