import 'package:latlong2/latlong.dart';

class Place {
  const Place(this.name, this.point);

  final String name;
  final LatLng point;
}

const places = [
  Place('Harbour', LatLng(53.54, 9.98)),
  Place('Old town', LatLng(53.55, 9.99)),
];
