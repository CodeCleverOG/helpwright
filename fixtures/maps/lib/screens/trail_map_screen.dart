import 'dart:math' show Point;

import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

/// Where the maplibre controller is kept: a static field, set when the map is created.
abstract final class MapRegistry {
  static MapLibreMapController? controller;
  static bool measuring = false;
}

/// maplibre_gl: layers and the tap callback are registered on the controller.
class TrailMapScreen extends StatefulWidget {
  const TrailMapScreen({super.key});

  @override
  State<TrailMapScreen> createState() => _TrailMapScreenState();
}

class _TrailMapScreenState extends State<TrailMapScreen> {
  static const _waypoints = <String, dynamic>{
    'type': 'FeatureCollection',
    'features': <dynamic>[],
  };

  void _onMapCreated(MapLibreMapController controller) {
    MapRegistry.controller = controller;
    controller.onFeatureTapped.add(_onFeatureTapped);
  }

  Future<void> _addLayers() async {
    final controller = MapRegistry.controller!;
    await controller.addGeoJsonSource('waypoints-source', _waypoints);
    await controller.addSymbolLayer(
      'waypoints-source',
      'waypoints-layer',
      const SymbolLayerProperties(
        textField: ['get', 'label'],
        iconImage: ['get', 'icon'],
      ),
    );
    await controller.addLineLayer(
      'waypoints-source',
      'route-layer',
      const LineLayerProperties(lineWidth: 3),
    );
  }

  void _onFeatureTapped(
    Point<double> point,
    LatLng coordinates,
    String id,
    String layerId,
    Annotation? annotation,
  ) {
    if (layerId != 'waypoints-layer') return;
    if (MapRegistry.measuring) return;
    if (id.startsWith('camp-')) {
      showModalBottomSheet<void>(
        context: context,
        builder: (context) => const CampSheet(),
      );
    } else {
      Navigator.push(
        context,
        MaterialPageRoute<void>(builder: (context) => WaypointScreen(id: id)),
      );
    }
  }

  @override
  void dispose() {
    MapRegistry.controller?.onFeatureTapped.remove(_onFeatureTapped);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Trails'),
        actions: [
          IconButton(
            tooltip: 'Measure',
            icon: const Icon(Icons.straighten),
            onPressed: () =>
                setState(() => MapRegistry.measuring = !MapRegistry.measuring),
          ),
        ],
      ),
      body: MapLibreMap(
        initialCameraPosition: const CameraPosition(
          target: LatLng(47.37, 8.54),
          zoom: 11,
        ),
        onMapCreated: _onMapCreated,
        onStyleLoadedCallback: _addLayers,
      ),
    );
  }
}

class CampSheet extends StatelessWidget {
  const CampSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return const ListTile(title: Text('Campsite'));
  }
}

class WaypointScreen extends StatelessWidget {
  const WaypointScreen({super.key, required this.id});

  final String id;

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Waypoint')));
  }
}
