import 'dart:math' show Point;

import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

/// maplibre_gl: a layer whose taps are switched off (no action, although the handler handles
/// it), a handler registered only when reporting is allowed, and a long-press on the map.
class RiversMapScreen extends StatefulWidget {
  const RiversMapScreen({super.key, this.canReport = false});

  final bool canReport;

  @override
  State<RiversMapScreen> createState() => _RiversMapScreenState();
}

class _RiversMapScreenState extends State<RiversMapScreen> {
  static const _rivers = <String, dynamic>{
    'type': 'FeatureCollection',
    'features': <dynamic>[],
  };

  MapLibreMapController? _controller;

  void _onMapCreated(MapLibreMapController controller) {
    _controller = controller;
    if (widget.canReport) {
      controller.onFeatureTapped.add(_onFeatureTapped);
    }
  }

  Future<void> _addLayers() async {
    final controller = _controller!;
    await controller.addGeoJsonSource('rivers', _rivers);
    await controller.addLineLayer(
      'rivers',
      'rivers-layer',
      const LineLayerProperties(lineWidth: 2),
      enableInteraction: false,
    );
    await controller.addCircleLayer(
      'rivers',
      'gauges-layer',
      const CircleLayerProperties(circleRadius: 6),
    );
  }

  void _onFeatureTapped(
    Point<double> point,
    LatLng coordinates,
    String id,
    String layerId,
    Annotation? annotation,
  ) {
    if (layerId == 'rivers-layer') {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('River')));
    } else if (layerId == 'gauges-layer') {
      showDialog<void>(
        context: context,
        builder: (context) =>
            const AlertDialog(title: Text('Report water level')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Rivers')),
      body: MapLibreMap(
        initialCameraPosition: const CameraPosition(
          target: LatLng(47.37, 8.54),
          zoom: 9,
        ),
        onMapCreated: _onMapCreated,
        onStyleLoadedCallback: _addLayers,
        onMapLongClick: (point, coordinates) => ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Spot saved'))),
      ),
    );
  }
}
