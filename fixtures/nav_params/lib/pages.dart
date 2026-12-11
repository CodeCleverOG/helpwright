import 'package:flutter/material.dart';

import 'tiles.dart';

class WelcomePage extends StatelessWidget {
  const WelcomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Welcome')),
      body: const PageTile(
        title: 'Pick a plot',
        page: PlotsPage(plot: 'new'),
      ),
    );
  }
}

class PlotsPage extends StatelessWidget {
  const PlotsPage({super.key, required this.plot});

  final String plot;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Plots')),
      body: Column(
        children: [
          const PageTile(title: 'Seeds', page: SeedsPage()),
          RouteTile(title: 'Harvest log', route: HarvestPage.route()),
        ],
      ),
    );
  }
}

class SeedsPage extends StatelessWidget {
  const SeedsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Seeds')));
  }
}

class HarvestPage extends StatelessWidget {
  const HarvestPage({super.key});

  static Route<void> route() {
    return MaterialPageRoute(builder: (_) => const HarvestPage());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Harvest log')));
  }
}
