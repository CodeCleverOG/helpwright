import 'package:flutter/material.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'messenger.dart';

part 'favorites.g.dart';

@riverpod
class Favorites extends _$Favorites {
  @override
  List<String> build() => [];

  void add(String item) {
    state = [...state, item];
    messengerKey.currentState?.showSnackBar(
      const SnackBar(content: Text('Saved to favorites')),
    );
  }
}
