import 'package:flutter/material.dart';

import 'app_sheet.dart';
import 'details_screen.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        children: [
          ListTile(
            leading: const Icon(Icons.info_outline),
            title: const Text('About'),
            onTap: () => showModalBottomSheet<void>(
              context: context,
              builder: (context) => const AboutSheet(),
            ),
          ),
          ListTile(
            title: const Text('Last note'),
            onTap: () => Navigator.of(context).push(DetailsScreen.route()),
          ),
          // Two sheets through the app's own helper: each is its own screen.
          ListTile(
            title: const Text('Rate'),
            onTap: () => showAppSheet<void>(
              context: context,
              builder: (_) => const RateSheet(),
            ),
          ),
          ListTile(
            title: const Text('Help'),
            onTap: () => showAppSheet<void>(
              context: context,
              builder: (_) => const HelpSheet(),
            ),
          ),
        ],
      ),
    );
  }
}

class AboutSheet extends StatelessWidget {
  const AboutSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Close'),
      ),
    );
  }
}
