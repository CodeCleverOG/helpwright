import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'models.dart';

class CartScreen extends StatelessWidget {
  const CartScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cart')),
      body: Consumer<Cart>(
        builder: (context, cart, child) => ElevatedButton(
          onPressed: () => cart.add('pear'),
          child: const Text('Add pear'),
        ),
      ),
    );
  }
}
