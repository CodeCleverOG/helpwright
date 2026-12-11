import 'package:flutter/material.dart';

/// Help topics. `heading` and `panel` switch on the topic, so their value is
/// known for each one: a text for `heading`, a widget for `panel`. `isPaid`
/// does not switch, so it stays a test of the topic.
enum Topic {
  billing,
  privacy,
  devices;

  String get heading => switch (this) {
    Topic.billing => 'Billing',
    Topic.privacy => 'Privacy',
    _ => 'Devices',
  };

  bool get isPaid => this == Topic.billing;

  Widget get panel {
    switch (this) {
      case billing:
        return const BillingPanel();
      case privacy:
        return const Text('Your data stays on this phone');
      case devices:
        return const Text('No devices yet');
    }
  }
}

class Entry {
  const Entry(this.label, this.icon);

  final String label;
  final IconData icon;
}

/// Tiles named by a topic's heading, read on the constant and through a list
/// of entries; each opens the one topic page with its topic.
class HelpScreen extends StatelessWidget {
  HelpScreen({super.key});

  final entries = [Entry(Topic.devices.heading, Icons.devices)];

  void _open(BuildContext context, Topic topic) => Navigator.push(
    context,
    MaterialPageRoute<void>(builder: (_) => TopicPage(topic: topic)),
  );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Help')),
      body: ListView(
        children: [
          ListTile(
            title: Text(Topic.billing.heading),
            onTap: () => _open(context, Topic.billing),
          ),
          ListTile(
            title: Text(Topic.privacy.heading),
            onTap: () => _open(context, Topic.privacy),
          ),
          ...entries.map(
            (e) => ListTile(
              leading: Icon(e.icon),
              title: Text(e.label),
              onTap: () => _open(context, Topic.devices),
            ),
          ),
        ],
      ),
    );
  }
}

/// One page for every topic: its body is the topic's panel.
class TopicPage extends StatelessWidget {
  const TopicPage({super.key, required this.topic});

  final Topic topic;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Topic')),
      body: Column(
        children: [
          topic.panel,
          if (topic.isPaid) const Text('Included in your plan'),
        ],
      ),
    );
  }
}

class BillingPanel extends StatelessWidget {
  const BillingPanel({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Text('Invoices arrive monthly'),
        TextButton(
          onPressed: () => Navigator.push(
            context,
            MaterialPageRoute<void>(builder: (_) => const InvoicesPage()),
          ),
          child: const Text('Invoices'),
        ),
      ],
    );
  }
}

class InvoicesPage extends StatelessWidget {
  const InvoicesPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Invoices')));
  }
}
