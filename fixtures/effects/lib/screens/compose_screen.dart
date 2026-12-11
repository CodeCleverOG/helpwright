import 'package:flutter/material.dart';

import '../state/inbox.dart';
import '../widgets/error_line.dart';
import '../widgets/limit_slider.dart';

/// A form checked by hand: a failed check sets a flag or an error text that
/// the screen shows, and the tap stops there.
class ComposeScreen extends StatefulWidget {
  const ComposeScreen({super.key});

  @override
  State<ComposeScreen> createState() => _ComposeScreenState();
}

class _ComposeScreenState extends State<ComposeScreen> {
  final _message = TextEditingController();
  final _email = TextEditingController();
  bool _missing = false;
  bool _sending = false;
  String? _error;
  double _priority = 2;
  bool _limitOn = false;
  double _limit = 50;

  void _send() {
    if (_message.text.isEmpty) {
      setState(() => _missing = true);
      return;
    }
    setState(() => _sending = true);
    inbox.add(title: 'Message sent');
    Navigator.pop(context);
  }

  void _invite() {
    final error = _check(_email.text);
    if (error != null) {
      setState(() => _error = error);
      return;
    }
    setState(() => _error = null);
    Navigator.pop(context);
  }

  String? _check(String email) {
    if (email.isEmpty) return 'Email is required';
    if (!email.contains('@')) return 'Enter a valid email';
    return null;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Compose')),
      body: Column(
        children: [
          TextField(controller: _message),
          ErrorLine(message: _missing ? 'Write a message first.' : null),
          FilledButton(
            onPressed: _sending ? null : _send,
            child: Text(_sending ? 'Sending…' : 'Send'),
          ),
          TextField(controller: _email),
          ErrorLine(message: _error),
          OutlinedButton(onPressed: _invite, child: const Text('Invite')),
          // Sliders: constant numbers are kept, a runtime start isn't.
          Slider(
            min: 1,
            max: 5,
            divisions: 4,
            value: _priority,
            label: 'Priority',
            onChanged: (v) => setState(() => _priority = v),
          ),
          Switch(
            value: _limitOn,
            onChanged: (on) => setState(() => _limitOn = on),
          ),
          // Off until the switch is on: its handler is picked by a test.
          LimitSlider(
            min: 10,
            max: 500,
            onChanged: _limitOn ? (v) => setState(() => _limit = v) : null,
          ),
        ],
      ),
    );
  }
}
