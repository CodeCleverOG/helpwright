import 'package:flutter/material.dart';

import '../widgets/titled_page.dart';

class HelpScreen extends StatelessWidget {
  const HelpScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return TitledPage(
      title: 'Help',
      trailing: TextButton(
        onPressed: () => Navigator.of(context).pop(),
        child: const Text('Sign out'),
      ),
    );
  }
}
