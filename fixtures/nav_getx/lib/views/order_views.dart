import 'package:flutter/material.dart';

/// Pages registered under a route no tap opens.

/// The controller opens `/orders` when it is ready, not from a tap.
class OrdersView extends StatelessWidget {
  const OrdersView({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Orders')));
  }
}

/// Registered under `/legacy`, which no code names.
class LegacyView extends StatelessWidget {
  const LegacyView({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Legacy')));
  }
}

/// Opened only by a link the app is started with.
class PromoView extends StatelessWidget {
  const PromoView({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Promo')));
  }
}
