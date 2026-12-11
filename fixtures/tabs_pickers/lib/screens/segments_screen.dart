import 'package:flutter/material.dart';

import 'cupertino_tabs_screen.dart';
import 'onboarding_screen.dart';

enum Layout { list, map }

/// A segmented button picks a value; the body shows the view for it.
class SegmentsScreen extends StatefulWidget {
  const SegmentsScreen({super.key});

  @override
  State<SegmentsScreen> createState() => _SegmentsScreenState();
}

class _SegmentsScreenState extends State<SegmentsScreen> {
  bool? _synced;
  Layout _layout = Layout.list;
  bool _loading = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Places')),
      body: Column(
        children: [
          SegmentedButton<Layout>(
            segments: const [
              ButtonSegment(value: Layout.list, label: Text('List')),
              ButtonSegment(value: Layout.map, label: Text('Map')),
            ],
            selected: {_layout},
            onSelectionChanged: (s) => setState(() => _layout = s.first),
          ),
          switch (_layout) {
            Layout.list => const PlaceList(),
            Layout.map => const Center(child: Text('Map of places')),
          },
          // A flag one button sets: a condition, not a view picker.
          TextButton(
            onPressed: () => setState(() => _loading = true),
            child: const Text('Refresh'),
          ),
          _loading ? const Text('Loading…') : const Text('Up to date'),
          // Taps set a flag to true and to false, and a test on null shows one of two things:
          // both values show the same side, so it picks nothing.
          TextButton(
            onPressed: () => setState(() => _synced = true),
            child: const Text('Mark synced'),
          ),
          TextButton(
            onPressed: () => setState(() => _synced = false),
            child: const Text('Mark unsynced'),
          ),
          _synced == null ? const Text('Never synced') : const SyncStatus(),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const CupertinoTabsScreen(),
              ),
            ),
            child: const Text('Account'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const OnboardingScreen(),
              ),
            ),
            child: const Text('Tour'),
          ),
        ],
      ),
    );
  }
}

class PlaceList extends StatelessWidget {
  const PlaceList({super.key});

  @override
  Widget build(BuildContext context) {
    return ListTile(title: const Text('Cafe'), onTap: () {});
  }
}

class SyncStatus extends StatelessWidget {
  const SyncStatus({super.key});

  @override
  Widget build(BuildContext context) => const Text('Sync status');
}
