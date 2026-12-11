import 'package:flutter/material.dart';

import '../i18n/texts.g.dart';
import '../labels.dart';
import 'add_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, this.user = 'Sam', this.count = 0});

  final String user;
  final int count;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(texts.home.title)),
      body: Column(
        children: [
          Text(texts.home.greeting(name: user)),
          Text(context.texts.home.items(n: count)),
          if (count == 0) Text(texts.home.empty),
          Text(Labels.welcome(user)),
          Text(Labels.count(count)),
          Text(Labels.plain(user)),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => Navigator.push(
          context,
          MaterialPageRoute<void>(builder: (_) => const AddScreen()),
        ),
        label: Text(texts.home.addItem),
      ),
    );
  }
}
