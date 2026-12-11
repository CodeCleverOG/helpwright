class Api {
  Future<void> register(String email, String password) async {
    if (email.endsWith('@test.invalid')) throw StateError('rejected');
  }
}
