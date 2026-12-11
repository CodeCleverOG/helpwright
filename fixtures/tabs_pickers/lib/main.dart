import 'package:flutter/material.dart';

import 'screens/segments_screen.dart';

void main() => runApp(const PickersApp());

class PickersApp extends StatelessWidget {
  const PickersApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(home: SegmentsScreen());
  }
}
