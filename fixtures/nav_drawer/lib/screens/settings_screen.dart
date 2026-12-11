import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // The drawer buttons are turned off or replaced: no implied buttons.
      appBar: AppBar(
        title: const Text('Settings'),
        automaticallyImplyLeading: false,
        actions: [
          Builder(
            builder: (context) => IconButton(
              tooltip: 'Account',
              icon: const Icon(Icons.person),
              onPressed: () => Scaffold.of(context).openEndDrawer(),
            ),
          ),
        ],
      ),
      endDrawer: kIsWeb ? null : const AccountDrawer(),
      body: const Center(child: Text('Nothing to set yet')),
    );
  }
}

class AccountDrawer extends StatelessWidget {
  const AccountDrawer({super.key});

  @override
  Widget build(BuildContext context) {
    return Drawer(
      child: ListTile(
        title: const Text('Sign out'),
        onTap: () => Navigator.pop(context),
      ),
    );
  }
}
