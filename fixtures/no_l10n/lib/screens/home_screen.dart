import 'package:flutter/material.dart';

import '../labels.dart';
import 'scan_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, required this.name, required this.email});

  final String name;
  final String email;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('Hello, $name'),
        actions: [
          IconButton(
            tooltip: '扫描',
            icon: const Icon(Icons.qr_code_scanner),
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(builder: (context) => const ScanScreen()),
            ),
          ),
          IconButton(icon: const Icon(Icons.share), onPressed: () {}),
        ],
      ),
      body: Column(
        children: [
          ElevatedButton(
            onPressed: () => ScaffoldMessenger.of(
              context,
            ).showSnackBar(const SnackBar(content: Text(Labels.savedMessage))),
            child: const Text(Labels.save),
          ),
          ElevatedButton(
            key: const Key('account_button'),
            onPressed: () {},
            child: Text(email),
          ),
          TextButton(
            onPressed: () {},
            child: const Text(
              'Delete '
              'account',
            ),
          ),
        ],
      ),
    );
  }
}
