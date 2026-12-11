import 'package:auto_route/auto_route.dart';

import 'router.gr.dart';

/// Whether the vault was unlocked while the app is open.
class Vault {
  bool unlocked = false;
}

final vault = Vault();

/// Sends the user to unlock first when the vault is locked.
class VaultGuard extends AutoRouteGuard {
  @override
  void onNavigation(NavigationResolver resolver, StackRouter router) {
    if (vault.unlocked) {
      resolver.next();
    } else {
      router.push(const UnlockRoute());
    }
  }
}
