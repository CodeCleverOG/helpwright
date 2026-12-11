import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  static const _noteIds = ['1', '2', '3'];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Notes')),
      body: ListView.builder(
        itemCount: _noteIds.length,
        itemBuilder: (context, index) {
          final id = _noteIds[index];
          return ListTile(
            title: Text('Note $id'),
            onTap: () => context.push('/notes/$id'),
          );
        },
      ),
      floatingActionButton: FloatingActionButton(
        tooltip: 'New note',
        onPressed: () => context.pushNamed('newNote'),
        child: const Icon(Icons.add),
      ),
    );
  }
}
