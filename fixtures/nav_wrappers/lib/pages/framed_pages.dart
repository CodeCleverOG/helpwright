import 'package:flutter/material.dart';

/// The app's own page frame: its Scaffold sits in a Stack beside decorations, through another
/// of the app's widgets. Pages built in it are screens; the frame itself is not.
class AppFrame extends StatelessWidget {
  const AppFrame({super.key, required this.title, required this.body});

  final String title;
  final Widget body;

  @override
  Widget build(BuildContext context) {
    final scaffold = Scaffold(
      appBar: AppBar(title: Text(title)),
      body: body,
    );
    return EdgeGuard(child: scaffold);
  }
}

/// Paints the screen edges around its child.
class EdgeGuard extends StatelessWidget {
  const EdgeGuard({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        const ColoredBox(color: Colors.black12),
        child,
        const Align(
          alignment: Alignment.centerRight,
          child: SizedBox(width: 8),
        ),
      ],
    );
  }
}

/// Nothing in the app's code opens this page in a way Helpwright reads: still a screen.
class ReportsPage extends StatelessWidget {
  const ReportsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return AppFrame(
      title: 'Reports',
      body: Column(
        children: [
          const Text('Monthly totals'),
          ElevatedButton(
            onPressed: () => Navigator.of(
              context,
            ).push(MaterialPageRoute(builder: (_) => const ExportPage())),
            child: const Text('Export'),
          ),
        ],
      ),
    );
  }
}

/// Its State's build returns one of two frames: the page is the widget, never its State.
class ExportPage extends StatefulWidget {
  const ExportPage({super.key});

  @override
  State<ExportPage> createState() => _ExportPageState();
}

class _ExportPageState extends State<ExportPage> {
  bool _done = false;

  @override
  Widget build(BuildContext context) {
    if (_done) {
      return const AppFrame(title: 'Export', body: Text('Saved to your files'));
    }
    return AppFrame(
      title: 'Export',
      body: TextButton(
        onPressed: () => setState(() => _done = true),
        child: const Text('Save as CSV'),
      ),
    );
  }
}

/// Two pages side by side: several children hold a Scaffold, so this is no single screen.
class SplitReports extends StatelessWidget {
  const SplitReports({super.key});

  @override
  Widget build(BuildContext context) {
    return const Row(
      children: [
        Expanded(child: ReportsPage()),
        Expanded(child: ExportPage()),
      ],
    );
  }
}

/// The app's own sheet frame. One tap opens it directly; other sheets build their own content
/// in it, and that content stays theirs.
class SheetFrame extends StatelessWidget {
  const SheetFrame({super.key, required this.title, required this.body});

  final String title;
  final Widget body;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(title),
        Flexible(child: body),
      ],
    );
  }
}

class FilterSheet extends StatelessWidget {
  const FilterSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return SheetFrame(
      title: 'Filter',
      body: TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Apply'),
      ),
    );
  }
}

/// Opens the frame directly, and a sheet built in it.
class SortBar extends StatelessWidget {
  const SortBar({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sort')),
      body: Row(
        children: [
          TextButton(
            onPressed: () => showModalBottomSheet<void>(
              context: context,
              builder: (_) => const SheetFrame(
                title: 'Sort by',
                body: Text('Newest first'),
              ),
            ),
            child: const Text('Sort'),
          ),
          TextButton(
            onPressed: () => showModalBottomSheet<void>(
              context: context,
              builder: (_) => const FilterSheet(),
            ),
            child: const Text('Filter'),
          ),
        ],
      ),
    );
  }
}
