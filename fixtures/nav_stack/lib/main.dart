import 'package:flutter/material.dart';

import 'app_state.dart';
import 'pages.dart';

void main() {
  runApp(const ShopApp());
}

class ShopApp extends StatefulWidget {
  const ShopApp({super.key});

  @override
  State<ShopApp> createState() => _ShopAppState();
}

class _ShopAppState extends State<ShopApp> {
  final _state = appState;
  late ShopRouter _router;

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    await _state.load();
    final router = ShopRouter(state: _state);
    setState(() {
      _router = router;
    });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(title: 'Shop', routerDelegate: _router);
  }
}

/// Shows the pages the app state asks for, bottom to top.
class ShopRouter extends RouterDelegate<Object>
    with ChangeNotifier, PopNavigatorRouterDelegateMixin<Object> {
  ShopRouter({required this.state}) {
    state.addListener(notifyListeners);
  }

  final AppState state;

  @override
  final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

  @override
  Widget build(BuildContext context) {
    return Navigator(
      key: navigatorKey,
      onDidRemovePage: (page) => state.closeAll(),
      pages: [
        if (state.ready) const MaterialPage(child: ProductsPage()),
        if (state.showCart) const MaterialPage(child: CartPage()),
        if (state.picked != null)
          MaterialPage(child: ProductPage(name: state.picked!)),
        if (state.showWelcome || !state.seenWelcome)
          const MaterialPage(child: WelcomePage()),
        if (!state.ready) const MaterialPage(child: LoadingPage()),
      ],
    );
  }

  @override
  Future<void> setNewRoutePath(Object configuration) async {}
}
