import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';

import '../router.gr.dart';

/// Tabs from generated route classes: the router shows one route per bar item, picked
/// by the bar's position. The bar sits in its own component, handed the router; wide screens
/// show the same tabs in a rail.
@RoutePage()
class LibraryScreen extends StatelessWidget {
  const LibraryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return AutoTabsRouter(
      routes: const [ShelfRoute(), ReadingRoute()],
      builder: (context, child) {
        final tabs = AutoTabsRouter.of(context);
        final wide = MediaQuery.sizeOf(context).width > 600;
        return Scaffold(
          appBar: AppBar(title: const Text('Library')),
          // Wide screens show the same tabs in a rail instead of the bottom bar.
          body: wide
              ? Row(
                  children: [
                    NavigationRail(
                      selectedIndex: tabs.activeIndex,
                      onDestinationSelected: tabs.setActiveIndex,
                      destinations: const [
                        NavigationRailDestination(
                          icon: Icon(Icons.shelves),
                          label: Text('Shelf'),
                        ),
                        NavigationRailDestination(
                          icon: Icon(Icons.menu_book),
                          label: Text('Reading'),
                        ),
                      ],
                    ),
                    Expanded(child: child),
                  ],
                )
              : child,
          bottomNavigationBar: wide ? null : LibraryBar(tabs: tabs),
        );
      },
    );
  }
}

class LibraryBar extends StatelessWidget {
  const LibraryBar({super.key, required this.tabs});

  final TabsRouter tabs;

  @override
  Widget build(BuildContext context) {
    return BottomNavigationBar(
      currentIndex: tabs.activeIndex,
      onTap: tabs.setActiveIndex,
      items: const [
        BottomNavigationBarItem(icon: Icon(Icons.shelves), label: 'Shelf'),
        BottomNavigationBarItem(icon: Icon(Icons.menu_book), label: 'Reading'),
      ],
    );
  }
}

@RoutePage()
class ShelfScreen extends StatelessWidget {
  const ShelfScreen({super.key});

  @override
  Widget build(BuildContext context) => const Center(child: Text('Your books'));
}

@RoutePage()
class ReadingScreen extends StatelessWidget {
  const ReadingScreen({super.key});

  @override
  Widget build(BuildContext context) =>
      const Center(child: Text('Now reading'));
}
