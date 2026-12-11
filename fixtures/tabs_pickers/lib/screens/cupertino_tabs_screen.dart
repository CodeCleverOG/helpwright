import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart' show ButtonSegment, SegmentedButton;

/// An iOS tab scaffold: its bar's items pick what its builder returns.
class CupertinoTabsScreen extends StatelessWidget {
  const CupertinoTabsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return CupertinoTabScaffold(
      tabBar: CupertinoTabBar(
        items: const [
          BottomNavigationBarItem(
            icon: Icon(CupertinoIcons.person),
            label: 'Profile',
          ),
          BottomNavigationBarItem(
            icon: Icon(CupertinoIcons.settings),
            label: 'Settings',
          ),
        ],
      ),
      tabBuilder: (context, index) => switch (index) {
        0 => const Center(child: Text('Your profile')),
        _ => const SettingsTab(),
      },
    );
  }
}

class SettingsTab extends StatefulWidget {
  const SettingsTab({super.key});

  @override
  State<SettingsTab> createState() => _SettingsTabState();
}

/// A sliding segmented control picks an index; an `IndexedStack` shows it.
class _SettingsTabState extends State<SettingsTab> {
  int _unit = 0;
  int _size = 1;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        CupertinoSlidingSegmentedControl<int>(
          groupValue: _unit,
          children: const {0: Text('Metric'), 1: Text('Imperial')},
          onValueChanged: (v) => setState(() => _unit = v ?? 0),
        ),
        // Choices that pick no view (a setting): a gap, not tabs.
        SegmentedButton<int>(
          segments: const [
            ButtonSegment(value: 1, label: Text('Small')),
            ButtonSegment(value: 2, label: Text('Large')),
          ],
          selected: {_size},
          onSelectionChanged: (s) => setState(() => _size = s.first),
        ),
        IndexedStack(
          index: _unit,
          children: const [Text('Kilometres'), Text('Miles')],
        ),
      ],
    );
  }
}
