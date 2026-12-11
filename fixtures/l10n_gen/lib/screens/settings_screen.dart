import 'package:flutter/material.dart';

import '../l10n_extension.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key, this.userName = 'Ana'});

  final String userName;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(context.l10n.settings)),
      body: Center(
        child: OutlinedButton(
          onPressed: () => Navigator.pop(context),
          child: Text(context.l10n.signOutAs(userName)),
        ),
      ),
    );
  }
}
