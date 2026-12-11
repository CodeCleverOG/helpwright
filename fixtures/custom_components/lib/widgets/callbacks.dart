import 'package:flutter/material.dart';

/// Calls the function it is given after a null check (`onTap!()`); with none, goes back.
class BackChip extends StatelessWidget {
  const BackChip({super.key, this.onTap});

  final GestureTapCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: () {
        if (onTap != null) {
          onTap!();
        } else {
          Navigator.of(context).pop();
        }
      },
      child: const Text('Back'),
    );
  }
}

/// Calls its callback through `?.call()`, from a helper method of its own.
class AvatarButton extends StatelessWidget {
  const AvatarButton({super.key, required this.onOpen});

  final VoidCallback? onOpen;

  Widget _avatar() {
    return InkWell(
      onTap: () => onOpen?.call(),
      child: const Icon(Icons.person),
    );
  }

  @override
  Widget build(BuildContext context) => _avatar();
}

/// Hands its own callback on to [AvatarButton], wrapped in a closure.
class ProfileHeader extends StatelessWidget {
  const ProfileHeader({super.key, this.onAvatar});

  final Function? onAvatar;

  @override
  Widget build(BuildContext context) {
    return AvatarButton(onOpen: () => onAvatar!());
  }
}

/// Its state calls `widget.onSubmit` with what was typed.
class CodeForm extends StatefulWidget {
  const CodeForm({super.key, required this.onSubmit});

  final ValueChanged<String> onSubmit;

  @override
  State<CodeForm> createState() => _CodeFormState();
}

class _CodeFormState extends State<CodeForm> {
  final _code = TextEditingController();

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        TextField(
          controller: _code,
          decoration: const InputDecoration(labelText: 'Code'),
        ),
        ElevatedButton(
          onPressed: () => widget.onSubmit(_code.text),
          child: const Text('Verify'),
        ),
      ],
    );
  }
}

/// A dialog whose OK button calls the function it is given, then closes.
class ConfirmBox extends StatelessWidget {
  const ConfirmBox({super.key, required this.message, required this.onOk});

  final String message;
  final VoidCallback onOk;

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      content: Text(message),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: () {
            onOk();
            Navigator.pop(context);
          },
          child: const Text('OK'),
        ),
      ],
    );
  }
}

/// Never calls the callback it is given: nothing taps it.
class QuietTile extends StatelessWidget {
  const QuietTile({super.key, required this.title, this.onHold});

  final String title;
  final VoidCallback? onHold;

  @override
  Widget build(BuildContext context) => ListTile(title: Text(title));
}

/// Two places open it with different callbacks: what a tap does depends on which.
class PickSheet extends StatelessWidget {
  const PickSheet({super.key, required this.onPick});

  final VoidCallback onPick;

  @override
  Widget build(BuildContext context) {
    return ListTile(title: const Text('Pick this'), onTap: onPick);
  }
}

/// Two icon-only buttons one call builds, recorded at that one call: two elements, each
/// with its own effect.
class NavRow extends StatelessWidget {
  const NavRow({super.key});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        InkWell(
          onTap: () => Navigator.pop(context),
          child: const Icon(Icons.arrow_back),
        ),
        InkWell(
          onTap: () => Navigator.of(context).popUntil((route) => route.isFirst),
          child: const Icon(Icons.home),
        ),
      ],
    );
  }
}
