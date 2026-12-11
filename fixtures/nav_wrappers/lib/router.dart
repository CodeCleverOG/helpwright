import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'pages/box_pages.dart';
import 'pages/details_page.dart';
import 'pages/gate.dart';
import 'pages/home_page.dart';
import 'pages/intro_page.dart';

/// The app's own route class: positional path and builder, handed up to GoRoute, its page
/// built in a block with a local and picked by a test (a fade or the plain page).
class AppRoute extends GoRoute {
  AppRoute(
    String path,
    Widget Function(GoRouterState s) builder, {
    List<GoRoute> routes = const [],
    this.useFade = false,
  }) : super(
         path: path,
         routes: routes,
         pageBuilder: (context, state) {
           final page = Scaffold(
             body: builder(state),
             resizeToAvoidBottomInset: false,
           );
           if (useFade) {
             return CustomTransitionPage(
               key: state.pageKey,
               child: page,
               transitionsBuilder: (context, animation, secondary, child) =>
                   FadeTransition(opacity: animation, child: child),
             );
           }
           return MaterialPage(child: page);
         },
       );

  final bool useFade;
}

/// A route class that also runs code of its own: more than handing its arguments up.
class LoggedRoute extends GoRoute {
  LoggedRoute(String path, Widget page)
    : super(path: path, builder: (context, state) => page) {
    debugPrint('route $path');
  }
}

final appRouter = GoRouter(
  routes: [
    AppRoute(
      '/',
      (s) => Gate(builder: (context) => const HomePage()),
      routes: [AppRoute('details', (s) => const DetailsPage())],
    ),
    AppRoute('/intro', (s) => const IntroPage(), useFade: true),
    LoggedRoute('/legacy', const LegacyPage()),
    // A page picked from a map by a path parameter: Helpwright can't read which one.
    GoRoute(
      path: '/box/:kind',
      builder: (context, state) => {
        'archive': const ArchivePage(),
        'trash': const TrashPage(),
      }[state.pathParameters['kind']]!,
    ),
  ],
);

/// More routes in a list of their own, read where they are declared: each entry is its own route
/// although every one is the same route class (they share its constructor's place).
final moreRoutes = <GoRoute>[
  AppRoute('/settings', (s) => const SettingsPage()),
  AppRoute('/about', (s) => const AboutPage()),
];
