import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

/// google_maps_flutter: markers are values with an onTap callback.
class OfficeMapScreen extends StatelessWidget {
  const OfficeMapScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Office')),
      body: GoogleMap(
        initialCameraPosition: const CameraPosition(
          target: LatLng(53.55, 9.99),
          zoom: 15,
        ),
        markers: {
          Marker(
            markerId: const MarkerId('hq'),
            position: const LatLng(53.55, 9.99),
            infoWindow: const InfoWindow(title: 'Head office'),
            onTap: () => showModalBottomSheet<void>(
              context: context,
              builder: (context) => const OfficeSheet(),
            ),
          ),
          const Marker(
            markerId: MarkerId('parking'),
            position: LatLng(53.551, 9.991),
          ),
        },
      ),
    );
  }
}

class OfficeSheet extends StatelessWidget {
  const OfficeSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return const ListTile(title: Text('Open Monday to Friday'));
  }
}
