import 'package:flutter/material.dart';

import 'pages.dart';
import 'prefs.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Prefs.load();
  runApp(const NotesApp());
}

/// The start page is not `home:` itself: `home:` is a frame (a back guard, a status strip) around
/// a Navigator of the app's own, and that Navigator's first route is the page users see.
class NotesApp extends StatelessWidget {
  const NotesApp({super.key});

  @override
  Widget build(BuildContext context) {
    final seen = Prefs.introSeen;
    return MaterialApp(
      title: 'Notes',
      home: BackGuard(
        child: Builder(
          builder: (context) {
            final pages = Stack(
              children: [
                StartNavigator(introSeen: seen),
                const StatusStrip(),
              ],
            );
            // Wide windows show a side panel beside the pages: the pages are the same both ways.
            if (MediaQuery.sizeOf(context).width > 900) {
              return Row(
                children: [
                  const SidePanel(),
                  Expanded(child: pages),
                ],
              );
            }
            return pages;
          },
        ),
      ),
    );
  }
}

/// Starts on the intro until it was seen, then on the notes list.
class StartNavigator extends StatelessWidget {
  const StartNavigator({super.key, required this.introSeen});

  final bool introSeen;

  @override
  Widget build(BuildContext context) {
    return HeroControllerScope(
      controller: MaterialApp.createMaterialHeroController(),
      child: Navigator(
        onGenerateRoute: (settings) =>
            Routes.fade(introSeen ? const NotesPage() : const IntroPage()),
      ),
    );
  }
}

/// Asks before leaving the app with the back button.
class BackGuard extends StatelessWidget {
  const BackGuard({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return PopScope(canPop: false, child: child);
  }
}

/// A thin strip over every page; shows nothing users act on.
class StatusStrip extends StatelessWidget {
  const StatusStrip({super.key});

  @override
  Widget build(BuildContext context) {
    return const Align(
      alignment: Alignment.topCenter,
      child: SizedBox(height: 2),
    );
  }
}

/// Shown beside the pages on wide windows. Helpwright reads no page it belongs to.
class SidePanel extends StatelessWidget {
  const SidePanel({super.key});

  @override
  Widget build(BuildContext context) {
    return const SizedBox(width: 240, child: Text('Shortcuts'));
  }
}

class Routes {
  static Route<T> fade<T>(Widget page) {
    return PageRouteBuilder<T>(
      transitionDuration: const Duration(milliseconds: 300),
      pageBuilder: (context, animation, secondary) => page,
    );
  }
}
