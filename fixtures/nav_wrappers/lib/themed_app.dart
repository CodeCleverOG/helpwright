import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

/// The app's own wrapper: the router reaches MaterialApp.router two steps down.
class ThemedApp extends StatefulWidget {
  const ThemedApp({super.key, required this.router});

  final GoRouter router;

  @override
  State<ThemedApp> createState() => _ThemedAppState();
}

class _ThemedAppState extends State<ThemedApp> {
  bool _dark = false;

  @override
  Widget build(BuildContext context) {
    return Builder(builder: (context) => _app(widget.router));
  }

  Widget _app(GoRouter router) {
    return MaterialApp.router(
      title: 'Wrappers',
      theme: _dark ? ThemeData.dark() : ThemeData.light(),
      routerConfig: router,
    );
  }
}
