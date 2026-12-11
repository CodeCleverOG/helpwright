import 'package:flutter/material.dart';

import 'app_state.dart';

/// The app's one state object, shared by the pages.
final appState = AppState();

class ProductsPage extends StatelessWidget {
  const ProductsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Products'),
        actions: [
          IconButton(
            tooltip: 'Cart',
            icon: const Icon(Icons.shopping_cart),
            onPressed: () => appState.openCart(true),
          ),
          IconButton(
            tooltip: 'Help',
            icon: const Icon(Icons.help),
            onPressed: () => appState.openWelcome(true),
          ),
        ],
      ),
      body: ListView(
        children: [
          ListTile(title: const Text('Tea'), onTap: () => appState.pick('Tea')),
        ],
      ),
    );
  }
}

class CartPage extends StatelessWidget {
  const CartPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cart')),
      body: Center(
        child: TextButton(
          onPressed: () => appState.openCart(false),
          child: const Text('Keep shopping'),
        ),
      ),
    );
  }
}

class ProductPage extends StatelessWidget {
  const ProductPage({super.key, required this.name});

  final String name;

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: Text(name)));
  }
}

class WelcomePage extends StatelessWidget {
  const WelcomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Welcome')),
      body: Center(
        child: ElevatedButton(
          onPressed: appState.finishWelcome,
          child: const Text('Start shopping'),
        ),
      ),
    );
  }
}

class LoadingPage extends StatelessWidget {
  const LoadingPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(body: Center(child: CircularProgressIndicator()));
  }
}
