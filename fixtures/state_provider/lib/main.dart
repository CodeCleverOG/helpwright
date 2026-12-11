import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'models.dart';
import 'shop_screen.dart';

void main() => runApp(const ShopApp());

class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (context) => Session()),
        ChangeNotifierProvider(create: (context) => Cart()),
      ],
      child: MaterialApp(navigatorKey: navigatorKey, home: const ShopScreen()),
    );
  }
}
