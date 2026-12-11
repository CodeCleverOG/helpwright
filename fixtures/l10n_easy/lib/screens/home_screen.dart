import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import 'add_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('home.title'.tr()),
        actions: [
          IconButton(
            tooltip: context.tr('home.language'),
            icon: const Icon(Icons.language),
            onPressed: () => showDialog<void>(
              context: context,
              builder: (context) => const LanguageDialog(),
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => Navigator.push(
          context,
          MaterialPageRoute<void>(builder: (context) => const AddScreen()),
        ),
        label: Text(tr('home.add')),
      ),
    );
  }
}

class LanguageDialog extends StatelessWidget {
  const LanguageDialog({super.key});

  @override
  Widget build(BuildContext context) {
    return SimpleDialog(
      title: Text('home.language'.tr()),
      children: [
        SimpleDialogOption(
          onPressed: () => context.setLocale(const Locale('en')),
          child: const Text('English'),
        ),
        SimpleDialogOption(
          onPressed: () => context.setLocale(const Locale('fr')),
          child: const Text('Français'),
        ),
      ],
    );
  }
}
