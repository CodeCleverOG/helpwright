import 'package:flutter/material.dart';

/// A job a button starts; its listeners hear when it is done (a generic command class, its
/// listener in a component's State, the button a torn-off method).
class Command<T> extends ChangeNotifier {
  Command(this._action);

  final Future<T> Function() _action;
  bool completed = false;

  Future<void> execute() async {
    await _action();
    completed = true;
    notifyListeners();
  }
}

class OrderModel {
  late final Command<void> place = Command<void>(_place);

  Future<void> _place() async {}
}

class OrderScreen extends StatelessWidget {
  const OrderScreen({super.key, required this.model});

  final OrderModel model;

  @override
  Widget build(BuildContext context) {
    // Leaving asks first: the back handler opens a dialog, not a tap.
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop) {
          showDialog<void>(
            context: context,
            builder: (context) =>
                const AlertDialog(title: Text('Leave without ordering?')),
          );
        }
      },
      child: Scaffold(
        appBar: AppBar(title: const Text('Order')),
        body: _PlaceBar(model: model),
      ),
    );
  }
}

class _PlaceBar extends StatefulWidget {
  const _PlaceBar({required this.model});

  final OrderModel model;

  @override
  State<_PlaceBar> createState() => _PlaceBarState();
}

class _PlaceBarState extends State<_PlaceBar> {
  @override
  void initState() {
    super.initState();
    widget.model.place.addListener(_onPlaced);
  }

  @override
  void dispose() {
    widget.model.place.removeListener(_onPlaced);
    super.dispose();
  }

  void _onPlaced() {
    if (widget.model.place.completed) {
      Navigator.push(
        context,
        MaterialPageRoute<void>(builder: (context) => const ReceiptScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return ElevatedButton(
      onPressed: widget.model.place.execute,
      child: const Text('Place order'),
    );
  }
}

class ReceiptScreen extends StatelessWidget {
  const ReceiptScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Receipt')));
  }
}
