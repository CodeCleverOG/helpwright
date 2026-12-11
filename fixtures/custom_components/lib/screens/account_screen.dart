import 'package:flutter/material.dart';

import '../widgets/callbacks.dart';
import 'help_screen.dart';
import 'setup_pages.dart';

/// Callbacks handed into the app's own components: each tap's effect is what
/// this screen passed in.
class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  int _visits = 0;

  void _openProfile() {
    showModalBottomSheet<void>(
      context: context,
      builder: (context) => const ProfileSheet(),
    );
  }

  void _verify(String code) {
    Navigator.push(
      context,
      MaterialPageRoute<void>(builder: (context) => const HelpScreen()),
    );
  }

  void _confirmSignOut() {
    showDialog<void>(
      context: context,
      builder: (context) => ConfirmBox(
        message: 'Sign out now?',
        onOk: () => ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Signed out'))),
      ),
    );
  }

  void _pick(VoidCallback onPick) {
    showModalBottomSheet<void>(
      context: context,
      builder: (context) => PickSheet(onPick: onPick),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: BackChip(onTap: () => setState(() => _visits++)),
        title: const Text('Account'),
      ),
      body: Column(
        children: [
          ProfileHeader(onAvatar: _openProfile),
          CodeForm(onSubmit: _verify),
          TextButton(onPressed: _confirmSignOut, child: const Text('Sign out')),
          TextButton(
            onPressed: () => _pick(() => setState(() => _visits = 1)),
            child: const Text('Pick plan'),
          ),
          TextButton(
            onPressed: () => _pick(_openProfile),
            child: const Text('Pick theme'),
          ),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) =>
                    StepOnePage(onDone: () => setState(() => _visits = 2)),
              ),
            ),
            child: const Text('Start setup'),
          ),
          const NavRow(),
          QuietTile(title: 'Plan', onHold: () => setState(() => _visits = 0)),
          Text('Visits: $_visits'),
        ],
      ),
    );
  }
}

class ProfileSheet extends StatelessWidget {
  const ProfileSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return const Column(children: [Text('Your profile'), BackChip()]);
  }
}
