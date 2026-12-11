import 'package:flutter/material.dart';
import 'package:get/get.dart';

import 'links.dart';
import 'translations.dart';
import 'views/cart_view.dart';
import 'views/home_view.dart';
import 'views/order_views.dart';
import 'views/product_view.dart';

void main() {
  LinkHandler.start();
  runApp(const ShopApp());
}

class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) {
    return GetMaterialApp(
      translations: AppTranslations(),
      locale: const Locale('en', 'US'),
      fallbackLocale: const Locale('en', 'US'),
      initialRoute: '/',
      getPages: [
        GetPage(
          name: '/',
          page: () => const HomeView(),
          binding: BindingsBuilder(() => Get.put(HomeController())),
        ),
        GetPage(name: '/cart', page: () => const CartView()),
        GetPage(name: '/product/:id', page: () => const ProductView()),
        GetPage(name: '/orders', page: () => const OrdersView()),
        GetPage(name: '/legacy', page: () => const LegacyView()),
        GetPage(name: '/promo', page: () => const PromoView()),
      ],
    );
  }
}
