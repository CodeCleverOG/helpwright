import 'package:flutter/material.dart';

import 'pages.dart';
import 'store.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final start = await _firstPage();
  runApp(GardenApp(start: start));
}

/// The page the app opens on: the plot list once a plot is chosen, else the welcome page.
Future<Widget> _firstPage() async {
  final plot = await Store.chosenPlot();
  if (plot == null) {
    return const WelcomePage();
  }
  return PlotsPage(plot: plot);
}

class GardenApp extends StatelessWidget {
  const GardenApp({super.key, required this.start});

  final Widget start;

  @override
  Widget build(BuildContext context) {
    return _shell(start);
  }

  Widget _shell(Widget first) {
    return MaterialApp(title: 'Garden', home: first);
  }
}
