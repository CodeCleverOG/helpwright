import 'package:flutter/material.dart';
import 'package:get/get.dart';

class ProductView extends StatelessWidget {
  const ProductView({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('product'.tr)),
      body: Center(
        child: ElevatedButton(
          onPressed: () => Get.bottomSheet(const ShareSheet()),
          child: Text('share'.tr),
        ),
      ),
    );
  }
}

class ShareSheet extends StatelessWidget {
  const ShareSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return Material(
      child: ListTile(
        leading: const Icon(Icons.link),
        title: Text('copy_link'.tr),
        onTap: () => Get.back<void>(),
      ),
    );
  }
}
