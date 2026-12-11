import 'package:flutter/material.dart';

import 'drawers.dart';
import 'help.dart';
import 'library_screen.dart';
import 'menu_screen.dart';

/// Each list button sets the drawer and then opens it, so it opens that drawer
/// only. Open does not set the field, so it can open any of the three.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  DrawerKind _drawer = DrawerKind.waypoints;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Home'),
        automaticallyImplyLeading: false,
      ),
      drawer: switch (_drawer) {
        DrawerKind.waypoints => const WaypointsDrawer(),
        DrawerKind.maps => const MapsDrawer(),
        DrawerKind.tracks => const TracksDrawer(),
      },
      body: Column(
        children: [
          TextButton(
            onPressed: () {
              setState(() => _drawer = DrawerKind.waypoints);
              Scaffold.of(context).openDrawer();
            },
            child: const Text('Waypoints'),
          ),
          TextButton(
            onPressed: () {
              setState(() => _drawer = DrawerKind.maps);
              Scaffold.of(context).openDrawer();
            },
            child: const Text('Maps'),
          ),
          TextButton(
            onPressed: () {
              setState(() => _drawer = DrawerKind.tracks);
              Scaffold.of(context).openDrawer();
            },
            child: const Text('Tracks'),
          ),
          TextButton(
            onPressed: () => Scaffold.of(context).openDrawer(),
            child: const Text('Open'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(builder: (_) => const MenuScreen()),
            ),
            child: const Text('Menu'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(builder: (_) => const LibraryScreen()),
            ),
            child: const Text('Library'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(builder: (_) => HelpScreen()),
            ),
            child: const Text('Help'),
          ),
        ],
      ),
    );
  }
}
