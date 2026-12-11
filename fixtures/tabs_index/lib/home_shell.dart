import 'package:flutter/material.dart';

import 'pages/account_page.dart';
import 'pages/inbox_page.dart';
import 'pages/search_page.dart';

enum Section {
  inbox,
  search,
  account;

  String get label => switch (this) {
    Section.inbox => 'Inbox',
    Section.search => 'Search',
    Section.account => 'Account',
  };
}

/// The bar's destinations come from `Section.values`; the body is picked by
/// the selected value's position, inside a builder.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  Section _section = Section.inbox;

  void _select(int index) => setState(() => _section = Section.values[index]);

  void _reset() => setState(() => _section = Section.inbox);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Builder(
        builder: (context) => IndexedStack(
          index: _section.index,
          children: [
            const InboxPage(),
            SearchPage(onClear: _reset),
            const AccountPage(),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _section.index,
        onDestinationSelected: _select,
        destinations: Section.values
            .map(
              (s) => NavigationDestination(
                icon: const Icon(Icons.circle),
                label: s.label,
              ),
            )
            .toList(),
      ),
    );
  }
}
