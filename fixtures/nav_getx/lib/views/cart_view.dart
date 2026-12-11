import 'package:flutter/material.dart';
import 'package:get/get.dart';

class CartView extends StatelessWidget {
  const CartView({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('cart'.tr)),
      body: Center(
        child: OutlinedButton(
          onPressed: () => Get.defaultDialog(
            title: 'clear_title'.tr,
            middleText: 'clear_body'.tr,
          ),
          child: Text('clear_cart'.tr),
        ),
      ),
    );
  }
}
