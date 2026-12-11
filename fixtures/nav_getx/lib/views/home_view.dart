import 'package:flutter/material.dart';
import 'package:get/get.dart';

import 'about_view.dart';

class HomeController extends GetxController {
  final count = 0.obs;
  final items = <String>[].obs;

  void addToCart() {
    count.value++;
    items.add('item');
    Get.snackbar('added_title'.tr, 'added_message'.tr);
  }

  @override
  void onReady() {
    super.onReady();
    if (items.length > 99) Get.toNamed<void>('/orders');
  }
}

class HomeView extends GetView<HomeController> {
  const HomeView({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('shop'.tr),
        actions: [
          IconButton(
            tooltip: 'cart'.tr,
            icon: const Icon(Icons.shopping_cart),
            onPressed: () => Get.toNamed('/cart'),
          ),
        ],
      ),
      body: Column(
        children: [
          ElevatedButton(
            onPressed: controller.addToCart,
            child: Text('add_to_cart'.tr),
          ),
          ElevatedButton(
            onPressed: () => Get.toNamed('/product/3'),
            child: Text('view_product'.tr),
          ),
          // A route name with a query: the route is the path before `?`.
          TextButton(
            onPressed: () => Get.toNamed('/cart?items=${controller.count}'),
            child: const Text('Checkout'),
          ),
          // A GetX list changed in place (`RxList`, a `ListBase`).
          TextButton(
            onPressed: () => controller.items.clear(),
            child: const Text('Empty cart'),
          ),
          TextButton(
            onPressed: () => Get.to(() => const AboutView()),
            child: Text('about'.tr),
          ),
        ],
      ),
    );
  }
}
