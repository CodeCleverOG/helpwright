import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'goodbye_screen.dart';
import 'models.dart';
import 'order_screen.dart';

class ShopScreen extends StatefulWidget {
  const ShopScreen({super.key});

  @override
  State<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends State<ShopScreen> {
  late final Session _session;

  @override
  void initState() {
    super.initState();
    _session = context.read<Session>();
    _session.addListener(_onSessionChanged);
  }

  @override
  void dispose() {
    _session.removeListener(_onSessionChanged);
    super.dispose();
  }

  void _onSessionChanged() {
    if (!_session.signedIn) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute<void>(builder: (context) => const GoodbyeScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<Cart>();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Shop'),
        actions: [
          IconButton(
            tooltip: 'Cart',
            icon: const Icon(Icons.shopping_cart),
            onPressed: cart.open,
          ),
        ],
      ),
      body: Column(
        children: [
          ElevatedButton(
            onPressed: () => context.read<Cart>().add('apple'),
            child: const Text('Add apple'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (context) => OrderScreen(model: OrderModel()),
              ),
            ),
            child: const Text('Order'),
          ),
          TextButton(
            onPressed: () =>
                Provider.of<Session>(context, listen: false).signOut(),
            child: const Text('Sign out'),
          ),
        ],
      ),
    );
  }
}
