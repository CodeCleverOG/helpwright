import 'package:flutter/material.dart';

import 'main.dart';

class IntroPage extends StatelessWidget {
  const IntroPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Welcome')),
      body: Center(
        child: ElevatedButton(
          onPressed: () => Navigator.of(
            context,
          ).pushReplacement(Routes.fade(const NotesPage())),
          child: const Text('Get started'),
        ),
      ),
    );
  }
}

class NotesPage extends StatelessWidget {
  const NotesPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Notes')),
      body: const Center(child: Text('No notes yet')),
      floatingActionButton: FloatingActionButton(
        tooltip: 'Pick a color',
        onPressed: () => showModalBottomSheet<void>(
          context: context,
          builder: (_) => const ColorSheet(),
        ),
        child: const Icon(Icons.palette),
      ),
    );
  }
}

/// A sheet with a Navigator of its own: it shows the color list first, and the list pushes its
/// shades inside the sheet.
class ColorSheet extends StatelessWidget {
  const ColorSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return Navigator(
      onDidRemovePage: (page) {},
      pages: const [MaterialPage(child: ColorList())],
    );
  }
}

class ColorList extends StatelessWidget {
  const ColorList({super.key});

  @override
  Widget build(BuildContext context) {
    return Material(
      child: ListView(
        children: [
          const ListTile(title: Text('Note color')),
          ListTile(
            title: const Text('Blue'),
            onTap: () => Navigator.of(
              context,
            ).push(MaterialPageRoute<void>(builder: (_) => const ShadesPage())),
          ),
        ],
      ),
    );
  }
}

class ShadesPage extends StatelessWidget {
  const ShadesPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Shades')),
      body: const Center(child: Text('Light blue')),
    );
  }
}
