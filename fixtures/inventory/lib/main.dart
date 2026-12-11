import 'package:flutter/material.dart';

import 'screens/home_screen.dart';
import 'screens/more_pages.dart';

void main() => runApp(const InventoryApp());

class InventoryApp extends StatelessWidget {
  const InventoryApp({super.key});

  @override
  Widget build(BuildContext context) {
    Reminder().start(context);
    return const MaterialApp(home: HomeScreen());
  }
}
