import 'package:flutter/material.dart';

/// A job that can fail. Two of them on one screen: their checks share the
/// name `failed` but are different conditions.
class Task extends ChangeNotifier {
  bool failed = false;

  void run() {
    failed = true;
    notifyListeners();
  }
}

class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _payment = Task();
  final _shipping = Task();

  @override
  void initState() {
    super.initState();
    _payment.addListener(_onChanged);
    _shipping.addListener(_onChanged);
  }

  void _onChanged() {
    if (_payment.failed) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Payment failed')));
    }
    if (_shipping.failed) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Shipping failed')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Checkout')),
      body: Column(
        children: [
          ElevatedButton(
            onPressed: () => _payment.run(),
            child: const Text('Pay'),
          ),
          ElevatedButton(
            onPressed: () => _shipping.run(),
            child: const Text('Ship'),
          ),
        ],
      ),
    );
  }
}
