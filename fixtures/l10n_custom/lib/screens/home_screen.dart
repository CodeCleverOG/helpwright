import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../strings.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(strings.title)),
      body: Column(
        children: [
          ElevatedButton(onPressed: () {}, child: const Text('book').tr()),
          TextButton(onPressed: () {}, child: Text('trips.share'.tr())),
          FilledButton(
            onPressed: () => ScaffoldMessenger.of(
              context,
            ).showSnackBar(SnackBar(content: Text(strings.saved))),
            child: Text(strings.save),
          ),
          OutlinedButton(onPressed: () {}, child: Text(strings.missing)),
        ],
      ),
    );
  }
}
