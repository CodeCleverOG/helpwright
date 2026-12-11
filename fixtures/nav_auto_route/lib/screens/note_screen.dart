import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';

@RoutePage()
class NoteScreen extends StatelessWidget {
  const NoteScreen({super.key, @PathParam('id') required this.id});

  final int id;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Note')),
      body: Center(
        child: TextButton(
          onPressed: () => context.router.maybePop(),
          child: const Text('Close'),
        ),
      ),
    );
  }
}
