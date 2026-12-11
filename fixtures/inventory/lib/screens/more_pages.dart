import 'package:flutter/material.dart';

/// Pages no path reaches. The orphan gap says whether code that
/// runs creates each one.

/// Nothing creates this page.
class UnusedPage extends StatelessWidget {
  const UnusedPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Unused')));
  }
}

/// Only a function nobody calls creates this page.
class ArchivePage extends StatelessWidget {
  const ArchivePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Archive')));
  }
}

Widget oldArchive() => const ArchivePage();

/// Opened by code that runs, but not from a tap: the app starts a reminder
/// while it builds.
class HistoryPage extends StatelessWidget {
  const HistoryPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('History')));
  }
}

class Reminder {
  void start(BuildContext context) {
    Future<void>.delayed(
      const Duration(days: 1),
      () => Navigator.of(
        context,
      ).push(MaterialPageRoute<void>(builder: (_) => const HistoryPage())),
    );
  }
}
