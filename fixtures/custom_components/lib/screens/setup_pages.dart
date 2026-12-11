import 'package:flutter/material.dart';

/// Hands the function it was given on to the next page.
class StepOnePage extends StatelessWidget {
  const StepOnePage({super.key, required this.onDone});

  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Step one')),
      body: TextButton(
        onPressed: () => Navigator.push(
          context,
          MaterialPageRoute<void>(
            builder: (context) => StepTwoPage(onDone: onDone),
          ),
        ),
        child: const Text('Next step'),
      ),
    );
  }
}

/// Hands it to a component, whose button calls it.
class StepTwoPage extends StatelessWidget {
  const StepTwoPage({super.key, required this.onDone});

  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Step two')),
      body: FinishButton(onFinish: onDone),
    );
  }
}

class FinishButton extends StatelessWidget {
  const FinishButton({super.key, required this.onFinish});

  final VoidCallback onFinish;

  @override
  Widget build(BuildContext context) {
    return FilledButton(
      onPressed: () => onFinish(),
      child: const Text('Finish'),
    );
  }
}
