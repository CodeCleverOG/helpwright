import 'package:flutter/material.dart';

import 'screens/inbox_screen.dart';

void main() => runApp(const MailApp());

class MailApp extends StatelessWidget {
  const MailApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(home: InboxScreen());
  }
}
