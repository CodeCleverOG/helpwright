import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:url_launcher/url_launcher_string.dart';

import '../widgets/choice_row.dart';
import '../widgets/swap.dart';
import 'compose_screen.dart';
import 'inbox_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  bool _liked = false;
  final _counter = ValueNotifier<int>(0);

  Future<void> _reload() async {
    setState(() => _liked = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Home')),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: ListView(
          children: [
            Dismissible(
              key: const ValueKey('note'),
              background: const Text('Delete'),
              onDismissed: (_) => _counter.value = 0,
              child: ListTile(
                title: const Text('Note'),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (context) => const ComposeScreen(),
                  ),
                ),
                onLongPress: () =>
                    Clipboard.setData(const ClipboardData(text: 'Note')),
              ),
            ),
            GestureDetector(
              onDoubleTap: () => setState(() => _liked = true),
              child: Text(_liked ? 'Liked' : 'Photo'),
            ),
            TextButton(
              onPressed: () => launchUrl(Uri.parse('https://example.com/help')),
              child: const Text('Open website'),
            ),
            TextButton(
              onPressed: () => launchUrlString('https://example.com/terms'),
              child: const Text('Terms'),
            ),
            TextButton(
              onPressed: () =>
                  SharePlus.instance.share(ShareParams(text: 'Hi')),
              child: const Text('Share'),
            ),
            IconButton(
              tooltip: 'Pick photo',
              icon: const Icon(Icons.photo),
              onPressed: () =>
                  ImagePicker().pickImage(source: ImageSource.gallery),
            ),
            TextButton(
              onPressed: () => FilePicker.pickFiles(),
              child: const Text('Attach file'),
            ),
            ChoiceRow(
              choices: const ['Day', 'Week'],
              onSelected: (_) => setState(() => _liked = false),
            ),
            TextButton(
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (context) => const InboxScreen(),
                ),
              ),
              child: const Text('Inbox'),
            ),
            TextButton(
              onPressed: () => HapticFeedback.vibrate(),
              child: const Text('Buzz'),
            ),
            Swap(
              child: TextButton(
                onPressed: () => _counter.value++,
                child: const Text('Count'),
              ),
            ),
            ListenableBuilder(
              listenable: _counter,
              child: TextButton(
                onPressed: () => _counter.value = 0,
                child: const Text('Reset'),
              ),
              builder: (context, child) =>
                  Padding(padding: const EdgeInsets.all(8), child: child),
            ),
          ],
        ),
      ),
    );
  }
}
