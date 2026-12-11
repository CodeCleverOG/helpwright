import 'package:flutter/material.dart';

/// Tabs inside a page: the bar is in a component given the page's
/// controller; the views are one built in place and one widget class.
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs = TabController(length: 2, vsync: this);

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: Column(
        children: [
          _ProfileTabs(controller: _tabs),
          Expanded(
            child: TabBarView(
              controller: _tabs,
              children: [
                const Center(child: Text('Signed out')),
                SavedList(onClear: () => _tabs.animateTo(0)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ProfileTabs extends StatelessWidget {
  const _ProfileTabs({required this.controller});

  final TabController controller;

  @override
  Widget build(BuildContext context) {
    return TabBar(
      controller: controller,
      tabs: const [
        Tab(text: 'Posts'),
        Tab(icon: Icon(Icons.bookmark)),
      ],
    );
  }
}

class SavedList extends StatelessWidget {
  const SavedList({super.key, required this.onClear});

  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Text('Nothing saved yet'),
        TextButton(onPressed: onClear, child: const Text('Clear')),
      ],
    );
  }
}
