import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../places.dart';

/// flutter_map: markers are widgets, built from a list. One marker has no tap handler.
class PlacesMapTab extends StatelessWidget {
  const PlacesMapTab({super.key});

  void _showPlace(BuildContext context, Place place) {
    showModalBottomSheet<void>(
      context: context,
      builder: (context) => PlaceSheet(place: place),
    );
  }

  @override
  Widget build(BuildContext context) {
    return FlutterMap(
      options: const MapOptions(
        initialCenter: LatLng(53.55, 9.99),
        initialZoom: 13,
      ),
      children: [
        TileLayer(
          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        ),
        MarkerLayer(
          markers: [
            for (final place in places)
              Marker(
                point: place.point,
                child: GestureDetector(
                  onTap: () => _showPlace(context, place),
                  child: const Icon(Icons.place),
                ),
              ),
            const Marker(
              point: LatLng(53.55, 10),
              child: Icon(Icons.my_location),
            ),
          ],
        ),
      ],
    );
  }
}

class PlaceSheet extends StatelessWidget {
  const PlaceSheet({super.key, required this.place});

  final Place place;

  @override
  Widget build(BuildContext context) {
    return ListTile(title: Text(place.name));
  }
}
