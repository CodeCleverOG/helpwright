import 'package:flutter/material.dart';
import 'package:maplibre/maplibre.dart';

/// maplibre: one onEvent callback for every event. A click asks which park was tapped; the
/// paths layer is never asked about. A long-press drops a pin.
class ParksMapScreen extends StatefulWidget {
  const ParksMapScreen({super.key});

  @override
  State<ParksMapScreen> createState() => _ParksMapScreenState();
}

class _ParksMapScreenState extends State<ParksMapScreen> {
  MapController? _controller;

  Future<void> _addLayers(StyleController style) async {
    await style.addSource(
      const GeoJsonSource(id: 'parks', data: '{"type":"FeatureCollection"}'),
    );
    await style.addLayer(
      const CircleStyleLayer(id: 'parks-layer', sourceId: 'parks'),
    );
    await style.addLayer(
      const LineStyleLayer(id: 'paths-layer', sourceId: 'parks'),
    );
  }

  void _onEvent(MapEvent event) {
    switch (event) {
      case MapEventClick():
        final parks =
            _controller?.featuresAtPoint(
              event.screenPoint,
              layerIds: ['parks-layer'],
            ) ??
            [];
        if (parks.isNotEmpty) {
          showModalBottomSheet<void>(
            context: context,
            builder: (context) => const ParkSheet(),
          );
        }
      case MapEventLongClick():
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Pin dropped')));
      default:
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Parks')),
      body: MapLibreMap(
        onMapCreated: (controller) => _controller = controller,
        onStyleLoaded: _addLayers,
        onEvent: _onEvent,
      ),
    );
  }
}

class ParkSheet extends StatelessWidget {
  const ParkSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return const ListTile(title: Text('Park details'));
  }
}
