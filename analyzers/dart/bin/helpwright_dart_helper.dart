import 'dart:io';

import 'package:helpwright_dart_helper/helpwright_dart_helper.dart';

Future<void> main(List<String> args) async {
  exitCode = await run(args, stdout, stderr, environment: Platform.environment);
  await stdout.flush();
}
