import 'package:test/test.dart';

import 'temp_project.dart';

/// The fingerprints of [files], by symbol.
Future<Map<String, String>> prints(Client c, Map<String, String> files) async {
  final result =
      await c.call('fingerprints', {
            'files': [
              for (final MapEntry(:key, :value) in files.entries)
                {'file': key, 'content': value},
            ],
          })
          as Map;
  return {
    for (final f in result['files'] as List)
      for (final d in ((f as Map)['declarations'] as List? ?? const []))
        (d as Map)['symbol'] as String: d['fingerprint'] as String,
  };
}

const base = '''
import 'b.dart';

/// Shows the list.
class Page extends Base {
  Page(this.title);
  Page.named() : title = 'x';
  final String title, subtitle = 'y';

  // Builds it.
  Object build() {
    return [title, () => go('/next')];
  }

  int get count => 1;
  set count(int v) {}
}

mixin Loud on Base {
  void shout() => print('!');
}

extension on String {
  int get twice => length * 2;
}

extension Named on int {
  int get half => this ~/ 2;
}

enum Tab { home, settings }

void main() => go('/');
final top = 1;

extension on double {
  String get label => 'x';
}
''';

void main() {
  late Client c;
  setUpAll(() async {
    c = await Client.open(
      tempProject({'lib/a.dart': base, 'lib/b.dart': 'class Base {}\n'}),
    );
  });

  test('names every declaration as `declarations` does, with lines', () async {
    final result =
        await c.call('fingerprints', {
              'files': [
                {'file': 'lib/a.dart', 'content': base},
              ],
            })
            as Map;
    final decls = ((result['files'] as List).single as Map)['declarations'];
    expect(
      [for (final d in decls as List) '${d['symbol']} ${d['kind']}'],
      [
        'demo#Page class',
        'demo#Page.named constructor',
        'demo#Page.title field',
        'demo#Page.subtitle field',
        'demo#Page.build method',
        'demo#Page.count getter',
        'demo#Loud mixin',
        'demo#Loud.shout method',
        r'demo#$unnamed extension',
        r'demo#$unnamed.twice getter',
        'demo#Named extension',
        'demo#Named.half getter',
        'demo#Tab enum',
        'demo#main function',
        'demo#top variable',
        // The second unnamed extension in the file, named as `declarations` names it.
        r'demo#$unnamed2 extension',
        r'demo#$unnamed2.label getter',
      ],
    );
    final page = (decls).first as Map;
    expect(page['line'], 4);
    expect(page['end'], 16);
    expect(page['fingerprint'], matches(RegExp(r'^[0-9a-f]{16}$')));
    final build = decls.firstWhere((d) => d['symbol'] == 'demo#Page.build');
    expect([build['line'], build['end']], [10, 12]);

    final names = await c.call('declarations', {'file': 'lib/a.dart'}) as Map;
    final declared = {
      for (final d in names['declarations'] as List) d['symbol'] as String,
    };
    expect(declared, {for (final d in decls) d['symbol'] as String});
  });

  test('formatting, comments, blank lines and moves change nothing', () async {
    final before = await prints(c, {'lib/a.dart': base});
    // Same tokens, other layout; comments added and removed; the members
    // in another order; a trailing comma `dart format` adds.
    const after = '''
import 'b.dart';
class Page   extends Base {
  int get count => 1;
  /* new comment */ set count(int v) {}

  Object build() { return [title, () => go('/next',),]; }
  Page(this.title);

  Page.named() : title = 'x';
  final String title, subtitle = 'y';
}
final top = 1; // a comment
void main() => go('/');
enum Tab { home, settings, }
extension Named on int {
  int get half => this ~/ 2;
}
extension on String { int get twice => length * 2; }
mixin Loud on Base { void shout() => print('!'); }
extension on double { String get label => 'x'; }
''';
    expect(await prints(c, {'lib/a.dart': after}), before);
  });

  test('any token change changes only its declaration', () async {
    final before = await prints(c, {'lib/a.dart': base});
    Future<Set<String>> changed(String from, String to) async {
      final now = await prints(c, {'lib/a.dart': base.replaceFirst(from, to)});
      return {
        for (final s in {...before.keys, ...now.keys})
          if (before[s] != now[s]) s,
      };
    }

    // A closure inside a function belongs to that function.
    expect(await changed("go('/next')", "go('/other')"), {'demo#Page.build'});
    expect(await changed('extends Base', 'extends Object'), {'demo#Page'});
    expect(await changed('Page(this.title);', 'Page(this.title) {}'), {
      'demo#Page',
    });
    expect(await changed("subtitle = 'y'", "subtitle = 'z'"), {
      'demo#Page.subtitle',
    });
    expect(await changed('set count(int v) {}', 'set count(int v) {v;}'), {
      'demo#Page.count',
    });
    expect(await changed("print('!')", "print('?')"), {'demo#Loud.shout'});
    expect(await changed('length * 2', 'length * 3'), {r'demo#$unnamed.twice'});
    expect(await changed('settings }', 'settings, about }'), {'demo#Tab'});
    expect(await changed('/// Shows the list.', '@deprecated'), {'demo#Page'});
    // A rename is one removed and one added.
    expect(await changed('void main()', 'void start()'), {
      'demo#main',
      'demo#start',
    });
  });

  test('a file that does not parse is an error, never a guess', () async {
    final result =
        await c.call('fingerprints', {
              'files': [
                {'file': 'lib/a.dart', 'content': 'class A { void f( }'},
                {'file': 'lib/c.dart', 'content': ''},
              ],
            })
            as Map;
    final [broken, empty] = result['files'] as List;
    expect((broken as Map).keys, ['file', 'error']);
    expect(broken['error'], startsWith('line 1: '));
    expect(empty, {'file': 'lib/c.dart', 'declarations': <Object>[]});
  });

  test('repeated names carry their file, as symbol ids do', () async {
    final c2 = await Client.open(
      tempProject({
        'lib/x/view.dart': 'class Card {}\n',
        'lib/y/view.dart': 'class Card {}\n',
        'lib/main.dart':
            "import 'x/view.dart' as x;\nimport 'y/view.dart' as y;\n",
      }),
    );
    final got = await prints(c2, {
      'lib/x/view.dart': 'class Card { int a = 1; }\n',
    });
    expect(got.keys, ['demo/x/view#Card', 'demo/x/view#Card.a']);
  });

  test('bad params are refused', () async {
    for (final params in [
      <String, Object?>{},
      {'files': 'lib/a.dart'},
      {
        'files': [
          {'file': 'lib/a.dart'},
        ],
      },
      {
        'files': [
          {'file': '', 'content': ''},
        ],
      },
    ]) {
      expect(() => c.call('fingerprints', params), throwsA(anything));
    }
  });

  test('a file of 3,000 declarations', () async {
    final big = StringBuffer();
    for (var i = 0; i < 1500; i++) {
      big.writeln('int f$i() => $i;');
      big.writeln('final v$i = $i;');
    }
    final watch = Stopwatch()..start();
    final got = await prints(c, {'lib/big.dart': big.toString()});
    expect(got, hasLength(3000));
    expect(got.values.toSet(), hasLength(3000));
    expect(watch.elapsed, lessThan(const Duration(seconds: 10)));
  });
}
