import 'package:flutter/material.dart';

import '../widgets/choices.dart';

enum Speed { slow, fast }

extension SpeedLabel on Speed {
  String get label => switch (this) {
    Speed.slow => 'Take it slow',
    Speed.fast => 'Go fast',
  };
}

/// Labels from lists known before the app runs: data objects
/// passed into a component, an enum's labels, items read by index.
class NextScreen extends StatefulWidget {
  const NextScreen({super.key});

  @override
  State<NextScreen> createState() => _NextScreenState();
}

class _NextScreenState extends State<NextScreen> {
  String _range = 'd';
  Speed _speed = Speed.slow;
  double _share = 10;

  @override
  Widget build(BuildContext context) {
    final ranges = [
      Choice(id: 'd', label: 'Day'),
      Choice(id: 'w', label: 'Week'),
    ];
    const shares = [10.0, 50.0];

    Widget rangeRow() {
      return ChoiceRow(
        choices: ranges,
        onSelected: (id) => setState(() => _range = id),
      );
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Next step')),
      body: Column(
        children: [
          rangeRow(),
          for (final s in Speed.values)
            TextButton(
              onPressed: () => setState(() => _speed = s),
              child: Text(s.label),
            ),
          for (var i = 0; i < shares.length; i++)
            TextButton(
              onPressed: () => setState(() => _share = shares[i]),
              child: Text('${shares[i].toInt()}%'),
            ),
          Text('$_range $_speed $_share'),
        ],
      ),
    );
  }
}
