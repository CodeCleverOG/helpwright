import 'package:flutter/material.dart';

import '../service.dart';

class DetailsScreen extends StatelessWidget {
  const DetailsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Details')),
      body: Column(
        children: [
          Text(DateTime.now().toString()),
          const Text(Hours.closed),
          const TextField(
            decoration: InputDecoration(
              labelText: 'Email',
              hintText: 'Enter your email',
              helperText: 'We will not share it',
            ),
          ),
        ],
      ),
    );
  }
}
