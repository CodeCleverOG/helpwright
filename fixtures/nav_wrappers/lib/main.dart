import 'package:flutter/material.dart';

import 'router.dart';
import 'themed_app.dart';

void main() {
  runApp(const App());
}

/// The app widget hands its router to the app's own wrapper around MaterialApp.router.
class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    return ThemedApp(router: appRouter);
  }
}
