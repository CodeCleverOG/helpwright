import 'package:flutter/material.dart';
import 'package:get/get.dart';

class AboutView extends StatelessWidget {
  const AboutView({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('about'.tr)),
      body: Center(
        child: TextButton(
          onPressed: () => Get.offAllNamed<void>('/'),
          child: Text('start_over'.tr),
        ),
      ),
    );
  }
}
