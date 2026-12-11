import 'package:flutter/material.dart';

/// Wraps ElevatedButton; the label and handler are parameters.
class PrimaryButton extends StatelessWidget {
  const PrimaryButton({super.key, required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ElevatedButton(onPressed: onTap, child: Text(label));
  }
}

/// Wraps a wrapper (two levels deep), and renames the handler parameter.
class DangerButton extends StatelessWidget {
  const DangerButton({super.key, required this.text, required this.action});

  final String text;
  final VoidCallback action;

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: Theme.of(
        context,
      ).copyWith(colorScheme: const ColorScheme.light(primary: Colors.red)),
      child: PrimaryButton(label: text, onTap: action),
    );
  }
}

/// A wrapper with its own fixed label.
class SaveButton extends StatelessWidget {
  const SaveButton({super.key, required this.onSave});

  final VoidCallback onSave;

  @override
  Widget build(BuildContext context) {
    return FilledButton(onPressed: onSave, child: const Text('Save'));
  }
}

/// Wraps IconButton; the tooltip is the label.
class IconAction extends StatelessWidget {
  const IconAction({
    super.key,
    required this.icon,
    required this.tooltip,
    this.onPressed,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return IconButton(tooltip: tooltip, icon: Icon(icon), onPressed: onPressed);
  }
}

/// A subclass of a framework button: a button by type, not by wrapping.
class PillButton extends OutlinedButton {
  PillButton({super.key, required super.onPressed, required String label})
    : super(child: Text(label));
}

/// Calls the app's function with the value it is given: two uses are two buttons.
class ViewModeButton extends StatelessWidget {
  const ViewModeButton({super.key, required this.icon, required this.mode});

  final IconData icon;
  final String mode;

  @override
  Widget build(BuildContext context) {
    return IconButton(icon: Icon(icon), onPressed: () => setViewMode(mode));
  }
}

void setViewMode(String mode) {}
