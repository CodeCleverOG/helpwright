import 'package:flutter/material.dart';

import '../i18n/texts.g.dart';

class AddScreen extends StatefulWidget {
  const AddScreen({super.key});

  @override
  State<AddScreen> createState() => _AddScreenState();
}

class _AddScreenState extends State<AddScreen> {
  String? _error;

  @override
  Widget build(BuildContext context) {
    final tr = AppTexts.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(tr.add.title)),
      body: Column(
        children: [
          if (_error != null) Text(_error!),
          TextButton(
            onPressed: () => setState(() => _error = tr.add.invalid),
            child: Text(tr.add.check),
          ),
          TextButton(
            onPressed: () => showDialog<void>(
              context: context,
              builder: (_) => AlertDialog(
                title: Text(tr.dialogs.remove.title),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    child: Text(tr.dialogs.remove.confirm),
                  ),
                ],
              ),
            ),
            child: Text(tr.dialogs.remove.confirm),
          ),
          FilledButton(
            onPressed: () {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text(tr.add.saved(item: 'Milk'))),
              );
              Navigator.pop(context);
            },
            child: Text(tr.add.save),
          ),
        ],
      ),
    );
  }
}
