import 'package:flutter/material.dart';

import '../state.dart';

/// One control built more than once: a card in a phone column and
/// in a wide two-column grid, a help button in both branches of a test. Each
/// is one action shown in every layout. A share button shown on wide screens
/// and, elsewhere, only to premium users stays two actions with their tests.
/// Ids never collide: the header `NOTES` and the title `Notes` are
/// two texts, and the tips button's test, dropped because the button is in
/// both branches, frees no id another test (the empty list's) then takes.
/// One guard over several effects, reading an argument, is one condition at
/// the guard.
class LayoutScreen extends StatelessWidget {
  const LayoutScreen({super.key, required this.notes});

  final List<String> notes;

  Widget _help(BuildContext context) => TextButton(
    onPressed: () => ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('Swipe a note to archive it'))),
    child: const Text('Help'),
  );

  Widget _tips(BuildContext context) => TextButton(
    onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Long-press a note to pin it')),
    ),
    child: const Text('Tips'),
  );

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width > 600;
    final portrait = MediaQuery.orientationOf(context) == Orientation.portrait;
    return Scaffold(
      appBar: AppBar(title: const Text('Notes')),
      body: Column(
        children: [
          const Text('NOTES'),
          if (notes.isEmpty) const Text('No notes yet'),
          portrait ? _tips(context) : Center(child: _tips(context)),
          wide
              ? Row(children: [_help(context), const _ShareButton()])
              : Column(children: [_help(context)]),
          if (user.isPremium) const _ShareButton(),
          TextButton(
            onPressed: () => _export(context, notes),
            child: const Text('Export'),
          ),
          Expanded(child: _list(wide)),
        ],
      ),
    );
  }

  void _export(BuildContext context, List<String> items) {
    if (items.isEmpty) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('Exporting')));
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('Exported')));
  }

  Widget _list(bool wide) {
    if (!wide) {
      return Column(
        children: [for (var i = 0; i < notes.length; i++) _NoteCard(notes[i])],
      );
    }
    return Column(
      children: [
        for (var i = 0; i < notes.length; i += 2)
          Row(
            children: [
              Expanded(child: _NoteCard(notes[i])),
              Expanded(
                child: i + 1 < notes.length
                    ? _NoteCard(notes[i + 1])
                    : const SizedBox.shrink(),
              ),
            ],
          ),
      ],
    );
  }
}

class _NoteCard extends StatelessWidget {
  const _NoteCard(this.title);

  final String title;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Column(
        children: [
          Text(title),
          OutlinedButton(
            onPressed: () => ScaffoldMessenger.of(
              context,
            ).showSnackBar(const SnackBar(content: Text('Archived'))),
            child: const Text('Archive'),
          ),
        ],
      ),
    );
  }
}

class _ShareButton extends StatelessWidget {
  const _ShareButton();

  @override
  Widget build(BuildContext context) {
    return IconButton(
      onPressed: () => ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Link copied'))),
      icon: const Icon(Icons.share),
    );
  }
}
