import 'package:flutter/material.dart';

/// Pages moved by the app's own buttons through their controller.
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _pages = PageController();

  void _go(int page) {
    _pages.animateToPage(
      page,
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeOut,
    );
  }

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Tour')),
      body: Column(
        children: [
          Row(
            children: [
              TextButton(onPressed: () => _go(0), child: const Text('Welcome')),
              TextButton(onPressed: () => _go(1), child: const Text('Ready')),
            ],
          ),
          Expanded(
            child: PageView(
              controller: _pages,
              children: const [
                Center(child: Text('Welcome to Places')),
                Center(child: Text('You are all set')),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
