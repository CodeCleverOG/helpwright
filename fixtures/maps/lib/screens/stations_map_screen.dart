import 'package:flutter/material.dart';
import 'package:mapbox_maps_flutter/mapbox_maps_flutter.dart';

/// mapbox_maps_flutter: the map hands its MapboxMap to a logic class that two screens share.
/// It adds a tappable layer, a layer without a tap handler, and a tappable annotation.
class StationsLogic {
  Future<void> attach(MapboxMap map, BuildContext context) async {
    final navigator = Navigator.of(context);
    await map.style.addLayer(
      SymbolLayer(id: 'stations-layer', sourceId: 'stations'),
    );
    await map.style.addLayer(LineLayer(id: 'lines-layer', sourceId: 'lines'));
    map.addInteraction(
      TapInteraction(
        FeaturesetDescriptor(layerId: 'stations-layer'),
        (feature, context) => navigator.push(
          MaterialPageRoute<void>(builder: (context) => const StationScreen()),
        ),
      ),
    );
    final depots = await map.annotations.createPointAnnotationManager();
    await depots.create(
      PointAnnotationOptions(
        geometry: Point(coordinates: Position(8.54, 47.37)),
        textField: 'Depot',
      ),
    );
    depots.tapEvents(
      onTap: (annotation) => showDialog<void>(
        context: navigator.context,
        builder: (context) => const AlertDialog(title: Text('Depot hours')),
      ),
    );
  }
}

final stationsLogic = StationsLogic();

class StationsMapScreen extends StatelessWidget {
  const StationsMapScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Stations')),
      body: MapWidget(
        onMapCreated: (map) => stationsLogic.attach(map, context),
        // ignore: deprecated_member_use (still common; the profile reads it)
        onTapListener: (gesture) => ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('No station here'))),
      ),
    );
  }
}

class NightStationsScreen extends StatelessWidget {
  const NightStationsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Night stations')),
      body: MapWidget(
        onMapCreated: (map) => stationsLogic.attach(map, context),
      ),
    );
  }
}

class StationScreen extends StatelessWidget {
  const StationScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Station')));
  }
}
