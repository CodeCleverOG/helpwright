import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

/// google_maps_flutter: a shape whose taps are on, a shape whose taps are off (no
/// consumeTapEvents), and a long-press on the map.
class CampusMapScreen extends StatelessWidget {
  const CampusMapScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Campus')),
      body: GoogleMap(
        initialCameraPosition: const CameraPosition(
          target: LatLng(51.75, -1.25),
          zoom: 16,
        ),
        onLongPress: (position) => ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Meeting point set'))),
        polygons: {
          Polygon(
            polygonId: const PolygonId('library'),
            points: const [LatLng(51.75, -1.25), LatLng(51.751, -1.251)],
            consumeTapEvents: true,
            onTap: () => showModalBottomSheet<void>(
              context: context,
              builder: (context) => const LibrarySheet(),
            ),
          ),
          Polygon(
            polygonId: const PolygonId('lawn'),
            points: const [LatLng(51.752, -1.25), LatLng(51.753, -1.251)],
            onTap: () => ScaffoldMessenger.of(
              context,
            ).showSnackBar(const SnackBar(content: Text('Lawn'))),
          ),
        },
      ),
    );
  }
}

class LibrarySheet extends StatelessWidget {
  const LibrarySheet({super.key});

  @override
  Widget build(BuildContext context) {
    return const ListTile(title: Text('Library opening hours'));
  }
}
