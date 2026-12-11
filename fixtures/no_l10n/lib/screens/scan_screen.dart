import 'package:flutter/material.dart';

class ScanScreen extends StatelessWidget {
  const ScanScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width > 600;
    final codes =
        ModalRoute.of(context)?.settings.arguments as List<String>? ?? const [];
    final header = Column(
      children: [
        const _Heading(title: 'Point at a code'),
        const Text('Hold the code inside the frame.'),
        if (codes.isEmpty)
          const Text('No codes scanned yet')
        else
          Text(codes.first),
        Text(codes.length > 3 ? 'Many codes' : 'A few codes'),
        Text('${codes.length} codes'),
      ],
    );
    return Scaffold(
      appBar: AppBar(title: const Text('扫描二维码')),
      body: Column(
        children: [
          wide ? Center(child: header) : header,
          InkWell(
            onTap: () {},
            child: const Column(
              children: [Text('Help'), Text('Tips for scanning')],
            ),
          ),
          TextButton(onPressed: () {}, child: const Text('扫描二维码')),
        ],
      ),
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) => Text(title.toUpperCase());
}
