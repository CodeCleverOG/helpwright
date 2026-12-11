import 'package:flutter/widgets.dart';

import 'main.dart';

/// Another entry file (`flutter run -t lib/main_dev.dart`): `main` hands over to a function.
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  bootstrap();
}

void bootstrap() => runApp(const NotesApp());
