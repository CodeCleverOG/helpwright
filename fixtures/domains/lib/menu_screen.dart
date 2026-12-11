import 'package:flutter/material.dart';

import 'pages.dart';

/// The body is the page whose id the field holds. Backup and About are written;
/// Settings is in the map and is not a view.
class MenuScreen extends StatefulWidget {
  const MenuScreen({super.key});

  @override
  State<MenuScreen> createState() => _MenuScreenState();
}

class _MenuScreenState extends State<MenuScreen> {
  String _page = Ids.backup;

  @override
  Widget build(BuildContext context) {
    final pages = {
      Ids.backup: const BackupPage(),
      Ids.about: const AboutPage(),
      Ids.settings: const SettingsPage(),
    };
    return Scaffold(
      appBar: AppBar(title: const Text('Menu')),
      body: pages[_page]!,
      bottomNavigationBar: Row(
        children: [
          TextButton(
            onPressed: () => setState(() => _page = Ids.backup),
            child: const Text('Backup'),
          ),
          TextButton(
            onPressed: () => setState(() => _page = Ids.about),
            child: const Text('About'),
          ),
        ],
      ),
    );
  }
}
