import 'package:auto_route/auto_route.dart';

import 'router.gr.dart';
import 'vault_guard.dart';

@AutoRouterConfig()
class AppRouter extends RootStackRouter {
  /// A guard held in a field, read by its type.
  final VaultGuard _vaultGuard = VaultGuard();

  @override
  late final List<AutoRoute> routes = [
    AutoRoute(page: HomeRoute.page, initial: true),
    AutoRoute(page: ProfileRoute.page, path: '/profile'),
    AutoRoute(page: NoteRoute.page, path: '/notes/:id'),
    AutoRoute(page: VaultRoute.page, path: '/vault', guards: [_vaultGuard]),
    AutoRoute(page: UnlockRoute.page, path: '/unlock'),
    AutoRoute(
      page: LibraryRoute.page,
      path: '/library',
      children: [
        AutoRoute(page: ShelfRoute.page, path: 'shelf'),
        AutoRoute(page: ReadingRoute.page, path: 'reading'),
      ],
    ),
  ];
}
