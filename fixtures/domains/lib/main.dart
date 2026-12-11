import 'package:flutter/material.dart';

import 'home_screen.dart';
import 'pages.dart';

void main() => runApp(const DomainsApp());

class DomainsApp extends StatelessWidget {
  const DomainsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      home: const HomeScreen(),
      routes: {
        '/history': (_) => const HistoryPage(),
        '/replies': (_) => const RepliesPage(),
        '/likes': (_) => const LikesPage(),
      },
    );
  }
}
