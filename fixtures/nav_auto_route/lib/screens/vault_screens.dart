import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';

/// Opened by a tap, guarded by `VaultGuard`.
@RoutePage()
class VaultScreen extends StatelessWidget {
  const VaultScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Vault')));
  }
}

/// Reached only through the guard, never by a tap.
@RoutePage()
class UnlockScreen extends StatelessWidget {
  const UnlockScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Unlock')));
  }
}
