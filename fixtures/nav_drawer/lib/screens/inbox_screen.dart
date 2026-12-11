import 'package:flutter/material.dart';

import 'filter_drawer.dart';
import 'settings_screen.dart';

class InboxScreen extends StatefulWidget {
  const InboxScreen({super.key});

  @override
  State<InboxScreen> createState() => _InboxScreenState();
}

class _InboxScreenState extends State<InboxScreen> {
  final _scaffoldKey = GlobalKey<ScaffoldState>();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      key: _scaffoldKey,
      // No `leading` and no `actions`: Flutter adds both drawer buttons.
      appBar: AppBar(title: const Text('Inbox')),
      drawer: Drawer(
        child: ListView(
          children: [
            ListTile(
              title: const Text('Settings'),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (context) => const SettingsScreen(),
                ),
              ),
            ),
          ],
        ),
      ),
      endDrawer: const FilterDrawer(),
      body: Center(
        child: TextButton(
          onPressed: () => _scaffoldKey.currentState?.openEndDrawer(),
          child: const Text('Filters'),
        ),
      ),
    );
  }
}
