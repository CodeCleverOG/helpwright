import 'package:flutter/material.dart';

/// A dialog shown from the constructor (`AuthDialog(context:)`).
class AuthDialog {
  AuthDialog({required BuildContext context}) {
    _show(context);
  }

  void _show(BuildContext context) {
    showDialog<void>(
      context: context,
      builder: (_) => const AlertDialog(
        title: Text('Login to your account'),
        content: Text('Enter your credentials'),
      ),
    );
  }
}
