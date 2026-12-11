import 'package:flutter/material.dart';

import '../state/inbox.dart';

/// Shows texts other screens wrote into app state.
class InboxScreen extends StatelessWidget {
  const InboxScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Inbox')),
      body: ListView(children: [for (final n in inbox.notices) Text(n.title)]),
    );
  }
}
