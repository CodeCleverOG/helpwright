import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../l10n.dart';

class AddScreen extends StatelessWidget {
  const AddScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('add.title'.t)),
      body: Center(
        child: FilledButton(
          onPressed: () {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text('add.saved'.tr(namedArgs: {'name': 'Milk'})),
              ),
            );
            Navigator.pop(context);
          },
          child: Text(translate('add.save')),
        ),
      ),
    );
  }
}
