import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../state.dart';
import 'upgrade_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Documents'),
        actions: [
          if (!kIsWeb)
            IconButton(
              tooltip: 'Scan',
              icon: const Icon(Icons.document_scanner),
              onPressed: () {},
            ),
        ],
      ),
      body: ListView(
        children: [
          if (user.isPremium)
            ElevatedButton(onPressed: () {}, child: const Text('Export PDF'))
          else
            TextButton(
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (context) => const UpgradeScreen(),
                ),
              ),
              child: const Text('Upgrade to export'),
            ),
          if (!kIsWeb && Platform.isIOS)
            TextButton(
              onPressed: () {},
              child: const Text('Restore purchases'),
            ),
          if (!kIsWeb && Platform.isAndroid)
            TextButton(
              onPressed: () {},
              child: const Text('Manage subscription'),
            ),
          if (defaultTargetPlatform == TargetPlatform.android)
            TextButton(
              onPressed: () {},
              child: const Text('Open system settings'),
            ),
          if (user.betaEnabled)
            ListTile(title: const Text('Try beta features'), onTap: () {}),
        ],
      ),
    );
  }
}
