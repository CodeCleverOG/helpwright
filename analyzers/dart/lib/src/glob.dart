/// `exclude.paths` globs, matched like the CLI's preflight does (Node's
/// `path.matchesGlob`): a path is excluded when it, or one of its folders,
/// matches. `test/glob_cases.json` holds cases that both sides check.
library;

final class Glob {
  Glob(this.pattern) : _re = RegExp('^${_translate(pattern)}\$');

  final String pattern;
  final RegExp _re;

  bool matches(String path) => _re.hasMatch(path);

  static String _translate(String glob) {
    final out = StringBuffer();
    var inBraces = false;
    for (var i = 0; i < glob.length; i++) {
      final c = glob[i];
      if (c == '*') {
        if (i + 1 < glob.length && glob[i + 1] == '*') {
          i++;
          final slashAfter = i + 1 < glob.length && glob[i + 1] == '/';
          final atSegmentStart = i == 1 || glob[i - 2] == '/';
          if (atSegmentStart && slashAfter) {
            i++;
            out.write('(?:[^/]+/)*'); // `**/`: any number of folders
          } else if (atSegmentStart && i + 1 == glob.length) {
            out.write('.*'); // trailing `**`: everything below
          } else {
            out.write('[^/]*');
          }
        } else {
          out.write('[^/]*');
        }
      } else if (c == '?') {
        out.write('[^/]');
      } else if (c == '{' && !inBraces) {
        inBraces = true;
        out.write('(?:');
      } else if (c == '}' && inBraces) {
        inBraces = false;
        out.write(')');
      } else if (c == ',' && inBraces) {
        out.write('|');
      } else {
        out.write(RegExp.escape(c));
      }
    }
    return out.toString();
  }
}

/// Whether [path] (relative, `/`-separated) or one of its folders matches.
bool isExcluded(String path, List<Glob> globs) {
  if (globs.isEmpty) return false;
  final parts = path.split('/');
  for (var n = 1; n <= parts.length; n++) {
    final prefix = parts.take(n).join('/');
    if (globs.any((g) => g.matches(prefix))) return true;
  }
  return false;
}
