import 'package:flutter/material.dart';

import 'router.dart';

void main() => runApp(const NotesApp());

class NotesApp extends StatelessWidget {
  const NotesApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(title: 'Notes', routerConfig: router);
  }
}
