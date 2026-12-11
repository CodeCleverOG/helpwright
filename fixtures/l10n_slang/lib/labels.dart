/// Texts the app writes itself, with a value filled in: not translated.
class Labels {
  static String welcome(String name) => 'Welcome back, $name';

  static String count(int n) => '$n in your list';

  /// Not a text known before the app runs: the name is the whole value.
  static String plain(String name) => name;
}
