/// A failure or a value, as fpdart's `Either`: [fold] is declared without a
/// body and each subclass implements it, so which function runs is known only
/// at runtime.
sealed class Outcome<L, R> {
  const Outcome();

  T fold<T>(T Function(L failure) onFailure, T Function(R value) onDone);

  /// Hands both functions on, as fpdart's `fold` calls `match`.
  T resolve<T>(T Function(L failure) onFailure, T Function(R value) onDone) =>
      fold(onFailure, onDone);
}

final class Failed<L, R> extends Outcome<L, R> {
  const Failed(this.failure);

  final L failure;

  @override
  T fold<T>(T Function(L failure) onFailure, T Function(R value) onDone) =>
      onFailure(failure);
}

final class Done<L, R> extends Outcome<L, R> {
  const Done(this.value);

  final R value;

  @override
  T fold<T>(T Function(L failure) onFailure, T Function(R value) onDone) =>
      onDone(value);
}

/// Signs out somewhere the app can't see; the app learns how it went.
abstract final class FancyAuth {
  static Future<Outcome<String, bool>> signOut() async => const Done(true);
}
