import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import 'app_shell.dart';
import 'banner_shell.dart';
import 'screens/account_screen.dart';
import 'screens/home_screen.dart';
import 'screens/new_note_screen.dart';
import 'screens/note_screen.dart';
import 'screens/premium_screen.dart';
import 'screens/settings_screen.dart';
import 'screens/sign_in_screen.dart';
import 'session.dart';

/// The router-wide guard, torn off: signed-out users are sent to sign in.
String? _signInFirst(BuildContext context, GoRouterState state) {
  if (session.signedIn || state.matchedLocation == '/sign-in') return null;
  return '/sign-in';
}

final router = GoRouter(
  redirect: _signInFirst,
  routes: [
    GoRoute(
      path: '/sign-in',
      builder: (context, state) => const SignInScreen(),
    ),
    StatefulShellRoute.indexedStack(
      builder: (context, state, navigationShell) =>
          AppShell(navigationShell: navigationShell),
      branches: [
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: '/',
              builder: (context, state) => const HomeScreen(),
              routes: [
                GoRoute(
                  path: 'notes/:id',
                  builder: (context, state) =>
                      NoteScreen(id: state.pathParameters['id']!),
                ),
                GoRoute(
                  path: 'new',
                  name: 'newNote',
                  builder: (context, state) => const NewNoteScreen(),
                ),
              ],
            ),
          ],
        ),
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: '/settings',
              builder: (context, state) => const SettingsScreen(),
              routes: [
                GoRoute(
                  path: 'account',
                  builder: (context, state) => const AccountScreen(),
                ),
              ],
            ),
          ],
        ),
      ],
    ),
    ShellRoute(
      builder: (context, state, child) => BannerShell(child: child),
      routes: [
        GoRoute(
          path: '/premium',
          redirect: (context, state) => session.isPremium ? null : '/',
          builder: (context, state) => const PremiumScreen(),
        ),
      ],
    ),
  ],
);
