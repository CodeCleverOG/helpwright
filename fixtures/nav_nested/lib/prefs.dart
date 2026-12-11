/// Values the app reads from storage when it starts.
class Prefs {
  static bool introSeen = false;

  static Future<void> load() async {
    introSeen = await _read('intro_seen') == '1';
  }

  static Future<String?> _read(String key) async => null;
}
