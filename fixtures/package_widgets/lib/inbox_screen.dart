import 'package:fancy_ui/fancy_ui.dart';
import 'package:flutter/material.dart';

import 'compose_screen.dart';

/// What to do after a sync: set by whoever builds the app.
void Function()? onSynced;

class InboxScreen extends StatelessWidget {
  const InboxScreen({super.key, this.isAdmin = false});

  final bool isAdmin;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Inbox')),
      body: Column(
        children: [
          FancyButton(
            label: 'Compose',
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => const ComposeScreen(),
              ),
            ),
          ),
          FancyButton(
            label: 'Clear',
            onTap: () => FancyDialog.confirm(context, title: 'Clear inbox?'),
          ),
          FancyButton(
            label: 'Report',
            onTap: () =>
                FancyDialog.confirm(context, title: 'Report?', danger: true),
          ),
          FancyButton(
            label: 'Block',
            onTap: () =>
                FancyDialog.confirm(context, title: 'Block?', danger: isAdmin),
          ),
          FancyButton(label: 'Share', onTap: () => FancyShare.share('Inbox')),
          PillButton(text: 'Starred', onTap: () {}),
          NativeBadge(
            text: 'Archive',
            onTap: () => ScaffoldMessenger.of(
              context,
            ).showSnackBar(const SnackBar(content: Text('Archived'))),
          ),
          const FancyCard(title: 'Tips'),
          FancyButton(
            label: 'Sign out',
            onTap: () async {
              try {
                final result = await FancyAuth.signOut();
                if (!context.mounted) return;
                result.fold(
                  (failure) => ScaffoldMessenger.of(
                    context,
                  ).showSnackBar(SnackBar(content: Text(failure))),
                  (_) => Navigator.pushReplacement(
                    context,
                    MaterialPageRoute<void>(
                      builder: (context) => const ComposeScreen(),
                    ),
                  ),
                );
              } catch (e) {
                ScaffoldMessenger.of(
                  context,
                ).showSnackBar(SnackBar(content: Text(e.toString())));
              }
            },
          ),
          FancyButton(
            label: 'Sync',
            onTap: () async {
              final result = await FancyAuth.signOut();
              if (!context.mounted) return;
              result.resolve(
                (failure) => showDialog<void>(
                  context: context,
                  builder: (context) =>
                      const AlertDialog(title: Text('Sync failed')),
                ),
                (_) => onSynced?.call(),
              );
            },
          ),
          FancyButton(
            label: 'Check in',
            onTap: () async {
              final result = await FancyAuth.signOut();
              if (!context.mounted) return;
              result.fold(
                (failure) => ScaffoldMessenger.of(
                  context,
                ).showSnackBar(const SnackBar(content: Text('Not checked in'))),
                (_) {},
              );
            },
          ),
        ],
      ),
    );
  }
}
