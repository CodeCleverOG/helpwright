import 'package:flutter/widgets.dart';

/// Shows the app's child only after a moment: its tree never returns the child directly.
class FancyGate extends StatefulWidget {
  const FancyGate({super.key, required this.child});

  final Widget child;

  @override
  State<FancyGate> createState() => _FancyGateState();
}

class _FancyGateState extends State<FancyGate> {
  Widget? _shown;

  @override
  void initState() {
    super.initState();
    Future<void>.delayed(
      Duration.zero,
      () => setState(() => _shown = widget.child),
    );
  }

  @override
  Widget build(BuildContext context) => _shown ?? const SizedBox.shrink();
}
