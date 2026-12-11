import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../widgets/buttons.dart';
import '../widgets/cards.dart';
import '../widgets/wrappers.dart';
import 'account_screen.dart';
import 'help_screen.dart';
import 'next_screen.dart';
import 'orders_screen.dart';
import 'refunds_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  void _openHelp(BuildContext context) {
    Navigator.push(
      context,
      MaterialPageRoute<void>(builder: (context) => const HelpScreen()),
    );
  }

  void _toast(BuildContext context, String text) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Home'),
        actions: [
          IconAction(
            icon: Icons.help_outline,
            tooltip: 'Help',
            onPressed: () => _openHelp(context),
          ),
          const ViewModeButton(icon: Icons.list, mode: 'list'),
          const ViewModeButton(icon: Icons.grid_view, mode: 'grid'),
        ],
      ),
      body: ListView(
        children: [
          const InfoCard(text: 'Welcome back'),
          PrimaryButton(
            label: 'Continue',
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute<void>(builder: (context) => const NextScreen()),
            ),
          ),
          DangerButton(
            text: 'Delete account',
            action: () => _toast(context, 'Account deleted'),
          ),
          SaveButton(onSave: () => _toast(context, 'Saved')),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const AccountScreen(),
              ),
            ),
            child: const Text('Account'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const OrdersScreen(),
              ),
            ),
            child: const Text('Orders'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const RefundsScreen(),
              ),
            ),
            child: const Text('Refunds'),
          ),
          PillButton(label: 'Filter', onPressed: () {}),
          TapCard(title: 'Read the guide', onTap: () => _openHelp(context)),
          const OptionalTapCard(child: Text('No tips yet')),
          OptionalTapCard(
            onTap: () => _openHelp(context),
            child: const Text('Tips'),
          ),
          TextButton(
            onPressed: () => _openHelp(context),
            child: const Text('FAQ'),
          ).padded(),
          linkRow('Contact us', () => _toast(context, 'Message sent')),
          Column(children: _extras(context)),
          _modes[DateTime.now().weekday % 2],
        ],
      ),
    );
  }

  /// A list built step by step: what it holds when it's returned.
  List<Widget> _extras(BuildContext context) {
    final items = <Widget>[const Text('More')];
    if (!kIsWeb) {
      items.add(
        OutlinedButton(
          onPressed: () => _toast(context, 'Thanks for rating'),
          child: const Text('Rate the app'),
        ),
      );
    }
    items.addAll([
      OutlinedButton(
        onPressed: () => _openHelp(context),
        child: const Text('Tutorials'),
      ),
    ]);
    return items;
  }

  /// One of these is shown, picked at runtime.
  static const _modes = <Widget>[
    ViewModeButton(icon: Icons.view_agenda, mode: 'cards'),
    ViewModeButton(icon: Icons.table_rows, mode: 'table'),
  ];
}
