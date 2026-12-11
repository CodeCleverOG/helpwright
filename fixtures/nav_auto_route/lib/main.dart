import 'package:flutter/material.dart';

import 'router.dart';

void main() => runApp(NotesApp());

class NotesApp extends StatelessWidget {
  NotesApp({super.key});

  final _router = AppRouter();

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(title: 'Notes', routerConfig: _router.config());
  }
}
