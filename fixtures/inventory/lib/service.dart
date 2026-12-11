import 'dart:io';

import 'package:flutter/material.dart';

/// A text kept on a field and shown by the screen that reads it.
class Hours {
  static const closed = 'Closed for the night';
}

/// Questions that travel as data. Nothing here shows them.
class Quiz {
  static const questions = ['What is 2 + 2?', 'What is 3 + 3?'];
}

/// An error text written in a catch. No screen shows it.
class Gate {
  late String error;

  void fail() {
    try {
      throw UnsupportedError(toString());
    } catch (_) {
      error = 'Could not save';
    }
  }
}

/// Strings that are not UI: a log line, a URL, a date pattern, a JSON key,
/// a header and a route name.
void prepare(BuildContext context, HttpHeaders headers, String userId) {
  debugPrint('loading');
  Uri.parse('https://example.com/help');
  RegExp(r'\d{4}-\d{2}-\d{2}');
  final body = {'id': userId};
  headers.set('authorization', 'Bearer token');
  Navigator.pushNamed(context, '/details');
  body.length;
}
