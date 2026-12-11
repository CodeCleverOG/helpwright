import 'package:flutter/material.dart';

/// Wraps its child routes with a banner: a shell, not a screen.
class BannerShell extends StatelessWidget {
  const BannerShell({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          const MaterialBanner(content: Text('Beta'), actions: [SizedBox()]),
          Expanded(child: child),
        ],
      ),
    );
  }
}
