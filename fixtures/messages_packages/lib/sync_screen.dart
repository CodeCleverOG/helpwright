import 'package:flutter/material.dart';
import 'package:flutter_smart_dialog/flutter_smart_dialog.dart';
import 'package:fluttertoast/fluttertoast.dart';

import 'utils.dart';

class SyncScreen extends StatelessWidget {
  const SyncScreen({super.key});

  Future<void> _sync() async {
    try {
      await Future<void>.delayed(Duration.zero);
      Fluttertoast.showToast(msg: 'Synced');
    } catch (_) {
      Utils.showErrorToast('Could not sync');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sync')),
      body: Column(
        children: [
          TextButton(onPressed: _sync, child: const Text('Sync now')),
          TextButton(
            onPressed: () => SmartDialog.showToast('Link copied'),
            child: const Text('Copy link'),
          ),
          TextButton(
            onPressed: () => SmartDialog.showNotify(
              msg: 'Report sent',
              notifyType: NotifyType.success,
            ),
            child: const Text('Send report'),
          ),
          TextButton(
            onPressed: () =>
                SmartDialog.show(builder: (_) => const AboutDialogBox()),
            child: const Text('About'),
          ),
        ],
      ),
    );
  }
}

class AboutDialogBox extends StatelessWidget {
  const AboutDialogBox({super.key});

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: () => SmartDialog.dismiss(),
      child: const Text('Close'),
    );
  }
}
