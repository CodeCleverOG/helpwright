import 'package:flutter/material.dart';

enum DrawerKind { waypoints, maps, tracks }

class WaypointsDrawer extends StatelessWidget {
  const WaypointsDrawer({super.key});

  @override
  Widget build(BuildContext context) {
    return const Drawer(child: Text('Waypoints'));
  }
}

class MapsDrawer extends StatelessWidget {
  const MapsDrawer({super.key});

  @override
  Widget build(BuildContext context) {
    return const Drawer(child: Text('Maps'));
  }
}

class TracksDrawer extends StatelessWidget {
  const TracksDrawer({super.key});

  @override
  Widget build(BuildContext context) {
    return const Drawer(child: Text('Tracks'));
  }
}
