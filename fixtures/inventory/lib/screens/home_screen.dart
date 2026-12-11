import 'package:flutter/material.dart';

import '../pin_sheet.dart';
import 'details_screen.dart';

/// One of each thing an app can show: a text, a navigation, a
/// dialog, a sheet shown by a plain class's method, a drawer and a message.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Home')),
      drawer: const Drawer(child: Text('Menu')),
      body: Builder(
        builder: (context) => Column(
          children: [
            const Text('Welcome'),
            ElevatedButton(
              onPressed: () => Navigator.of(
                context,
              ).push(MaterialPageRoute(builder: (_) => const DetailsScreen())),
              child: const Text('Details'),
            ),
            TextButton(
              onPressed: () => showDialog(
                context: context,
                builder: (_) => const AlertDialog(title: Text('Delete?')),
              ),
              child: const Text('Delete'),
            ),
            TextButton(
              onPressed: () => PinSheet(context).show(),
              child: const Text('Pin'),
            ),
            IconButton(
              onPressed: () => Scaffold.of(context).openDrawer(),
              icon: const Icon(Icons.menu),
            ),
            TextButton(
              onPressed: () => ScaffoldMessenger.of(
                context,
              ).showSnackBar(const SnackBar(content: Text('Saved'))),
              child: const Text('Save'),
            ),
            TextButton(
              onPressed: () => Rewards().release(),
              child: const Text('Release'),
            ),
          ],
        ),
      ),
    );
  }
}

/// The rule behind a tap: Release calls [Rewards.release], which
/// calls [Wallet.add].
class Wallet {
  void add() {}
}

class Rewards {
  void release() => Wallet().add();
}
