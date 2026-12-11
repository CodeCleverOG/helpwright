import 'package:flutter/material.dart';

import 'more_maps.dart';
import 'office_map_screen.dart';
import 'trail_map_screen.dart';

/// A tab without a map.
class PlacesListTab extends StatelessWidget {
  const PlacesListTab({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Places')),
      body: Column(
        children: [
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const OfficeMapScreen(),
              ),
            ),
            child: const Text('Office map'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const TrailMapScreen(),
              ),
            ),
            child: const Text('Trail map'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const ParksMapScreen(),
              ),
            ),
            child: const Text('Parks map'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const RiversMapScreen(),
              ),
            ),
            child: const Text('Rivers map'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const CampusMapScreen(),
              ),
            ),
            child: const Text('Campus map'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const StationsMapScreen(),
              ),
            ),
            child: const Text('Stations map'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const NightStationsScreen(),
              ),
            ),
            child: const Text('Night stations'),
          ),
        ],
      ),
    );
  }
}
