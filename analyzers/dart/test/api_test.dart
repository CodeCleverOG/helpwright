import 'dart:convert';

import 'package:test/test.dart';

import 'temp_project.dart';

/// Shorthand for NCM pieces in expectations.
Map<String, Object?> lit(Object? v) => {'t': 'literal', 'value': v};

Object? at(Object? json, List<Object> path) {
  var node = json;
  for (final key in path) {
    node = key is int ? (node as List)[key] : (node as Map)[key];
  }
  return node;
}

void main() {
  group('files and declarations', () {
    test(
      'lists lib/ files sorted, skipping hidden folders, nested packages and excludes',
      () async {
        final dir = tempProject({
          'lib/main.dart': '',
          'lib/首页/页面.dart': '',
          'lib/b.dart': '',
          'lib/.hidden/x.dart': '',
          'lib/debug/y.dart': '',
          'lib/nested/pubspec.yaml': 'name: nested\n',
          'lib/nested/lib/z.dart': '',
          'lib/notes.txt': '',
          'test/a_test.dart': '',
        });
        final c = await Client.open(dir, exclude: ['lib/debug/**']);
        expect((await c.call('files') as Map)['files'], [
          'lib/b.dart',
          'lib/main.dart',
          'lib/首页/页面.dart',
        ]);
      },
    );

    test('an app with no lib/ has no files', () async {
      final c = await Client.open(tempProject({}));
      expect((await c.call('files') as Map)['files'], isEmpty);
    });

    test(
      'declarations: every top-level kind, private names, unnamed extensions',
      () async {
        final dir = tempProject({
          'lib/a.dart': '''
class Base {}
class _Private extends Base {}
mixin M {}
enum E { a, b }
extension on String { int get twice => length * 2; }
extension Named on int {}
void topFn() {}
final topVar = 1;
int get topGetter => 2;
typedef Fn = void Function();
class Screen {
  Screen(this.title);
  Screen.empty() : title = '';
  final String title;
  static const max = 3, min = 1;
  void open() {}
  set label(String v) {}
}
extension on double { String get label => 'x'; }
''',
        });
        final c = await Client.open(dir);
        final decls =
            (await c.call('declarations', {'file': 'lib/a.dart'})
                    as Map)['declarations']
                as List;
        expect(
          [for (final d in decls) '${(d as Map)['kind']} ${d['symbol']}'],
          [
            'class demo#Base',
            'class demo#_Private',
            'mixin demo#M',
            'enum demo#E',
            r'extension demo#$unnamed',
            r'getter demo#$unnamed.twice',
            'extension demo#Named',
            'function demo#topFn',
            'variable demo#topVar',
            'getter demo#topGetter',
            // Members follow their class, in source order.
            'class demo#Screen',
            // The unnamed constructor shares the class's handle: left out.
            'constructor demo#Screen.empty',
            'field demo#Screen.title',
            'field demo#Screen.max',
            'field demo#Screen.min',
            'method demo#Screen.open',
            'getter demo#Screen.label',
            // A second unnamed extension in the file has its own name.
            r'extension demo#$unnamed2',
            r'getter demo#$unnamed2.label',
          ],
        );
        final open = decls.firstWhere(
          (d) => (d as Map)['symbol'] == 'demo#Screen.open',
        );
        expect(at(open, ['span']), {'file': 'lib/a.dart', 'line': 16});
        expect(at(open, ['supertypes']), isEmpty);
        final private = decls[1] as Map;
        expect(private['decl'], 'package:demo/a.dart#_Private');
        expect(private['supertypes'], ['dart:core#Object', 'demo#Base']);
        expect(private['span'], {'file': 'lib/a.dart', 'line': 2});
      },
    );

    test(
      'declarations: annotations in source order, left out when none',
      () async {
        final dir = tempProject({
          'lib/a.dart': '''
class Route {
  const Route({this.name});
  final String? name;
}
const page = Route();
@Route(name: 'x')
@page
@Deprecated('old')
class Annotated {}
class Plain {}
''',
        });
        final c = await Client.open(dir);
        final decls =
            (await c.call('declarations', {'file': 'lib/a.dart'})
                    as Map)['declarations']
                as List;
        final bySymbol = {for (final d in decls) (d as Map)['symbol']: d};
        expect((bySymbol['demo#Annotated'] as Map)['annotations'], [
          'demo#Route',
          'demo#page',
          'dart:core#Deprecated',
        ]);
        expect(
          (bySymbol['demo#Plain'] as Map).containsKey('annotations'),
          false,
        );
        final resolved =
            (await c.call('resolve', {'symbol': 'demo#Annotated'})
                    as Map)['declaration']
                as Map;
        expect(resolved['annotations'], hasLength(3));
      },
    );

    test('declarations: a method or getter with no body is abstract', () async {
      final dir = tempProject({
        'lib/a.dart': '''
abstract class Outcome {
  T fold<T>(T Function() onFailure, T Function() onDone);
  bool get isDone;
  void reset() {}
}
class Done implements Outcome {
  @override
  T fold<T>(T Function() onFailure, T Function() onDone) => onDone();
  @override
  bool get isDone => true;
  @override
  void reset() {}
}
''',
      });
      final c = await Client.open(dir);
      final abstracts = <Object?, Object?>{};
      for (final symbol in [
        'demo#Outcome',
        'demo#Outcome.fold',
        'demo#Outcome.isDone',
        'demo#Outcome.reset',
        'demo#Done.fold',
        'demo#Done.isDone',
      ]) {
        final resolved =
            (await c.call('resolve', {'symbol': symbol}) as Map)['declaration']
                as Map;
        abstracts[symbol] = resolved['abstract'];
      }
      expect(abstracts, {
        'demo#Outcome': null,
        'demo#Outcome.fold': true,
        'demo#Outcome.isDone': true,
        'demo#Outcome.reset': null,
        'demo#Done.fold': null,
        'demo#Done.isDone': null,
      });
    });

    test(
      'declarations: a variable\'s starting value when it is a literal',
      () async {
        final dir = tempProject({
          'lib/a.dart': '''
bool started = false;
const limit = 3;
String? picked;
int count = limit;
class Store {
  bool _open = false;
  double ratio = 0.5;
  String name = 'Shop';
  String label = 'Shop \$ratio';
  Object? item;
  late Object cache;
  final List<int> ids = [];
  void open() => _open = true;
}
''',
        });
        final c = await Client.open(dir);
        final listed = {
          for (final d
              in (await c.call('declarations', {'file': 'lib/a.dart'})
                      as Map)['declarations']
                  as List)
            (d as Map)['symbol']: d['initial'],
        };
        final expected = {
          'demo#started': {'t': 'literal', 'value': false},
          'demo#limit': {'t': 'literal', 'value': 3},
          'demo#picked': {'t': 'literal', 'value': null},
          'demo#count': null,
          'demo#Store._open': {'t': 'literal', 'value': false},
          'demo#Store.ratio': {'t': 'literal', 'value': 0.5},
          'demo#Store.name': {'t': 'literal', 'value': 'Shop'},
          'demo#Store.label': null,
          'demo#Store.item': {'t': 'literal', 'value': null},
          'demo#Store.cache': null,
          'demo#Store.ids': null,
        };
        for (final MapEntry(:key, :value) in expected.entries) {
          expect(listed[key], value, reason: '$key in declarations');
          final resolved =
              (await c.call('resolve', {'symbol': key}) as Map)['declaration']
                  as Map;
          expect(resolved['initial'], value, reason: '$key by resolve');
        }
      },
    );

    test('unknown files and bad paths are errors', () async {
      final c = await Client.open(tempProject({'lib/a.dart': ''}));
      for (final file in [
        'lib/x.dart',
        '../a.dart',
        '/abs.dart',
        r'lib\a.dart',
        'lib//a.dart',
      ]) {
        await expectLater(
          c.call('declarations', {'file': file}),
          throwsA(anything),
          reason: file,
        );
      }
    });

    test('a very large file', () async {
      final source = StringBuffer();
      for (var i = 0; i < 3000; i++) {
        source.writeln('class C$i { String build() => "c$i"; }');
      }
      final c = await Client.open(tempProject({'lib/big.dart': '$source'}));
      final decls =
          (await c.call('declarations', {'file': 'lib/big.dart'})
                  as Map)['declarations']
              as List;
      // Each class and its method.
      expect(decls, hasLength(6000));
      expect(await c.tree('big.dart', 'C2999'), lit('c2999'));
      expect(at((decls.last as Map), ['span', 'line']), 3000);
    });
  });

  group('diagnostics', () {
    test(
      'reports errors, warnings and infos, sorted, for all files or the ones asked',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/b.dart': "import 'dart:io';\nint x = 'a';\n",
            'lib/a.dart': 'void f() { undefinedThing(); }\n',
            'lib/ok.dart': 'void g() {}\n',
          }),
        );
        final all = (await c.call('diagnostics') as Map)['diagnostics'] as List;
        expect(
          [
            for (final d in all)
              '${(d as Map)['file']}:${d['line']} ${d['severity']} ${d['code']}',
          ],
          [
            'lib/a.dart:1 error undefined_function',
            'lib/b.dart:1 warning unused_import',
            'lib/b.dart:2 error invalid_assignment',
          ],
        );
        expect(at(all[0], ['message']), contains('undefinedThing'));
        final one =
            (await c.call('diagnostics', {
                  'files': ['lib/ok.dart'],
                })
                as Map)['diagnostics'];
        expect(one, isEmpty);
        await expectLater(
          c.call('diagnostics', {
            'files': ['lib/nope.dart'],
          }),
          throwsA(anything),
        );
      },
    );
  });

  group('resolve, typeOf, isSubtype', () {
    test('a name two app files declare carries its file; handles '
        'never change', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart':
              'class _Dup {}\nclass Shape {}\nclass Square extends Shape {}\n',
          'lib/b.dart': 'import "a.dart";\nclass _Dup {\n  int n = 0;\n}\n',
          'lib/v1.2/c.dart': 'class _Dup {}\n',
          'lib/main.dart':
              'import "a.dart";\nimport "b.dart";\nimport "v1.2/c.dart";\n'
              'const String title = "x";\n',
        }),
      );
      expect(
        ((await c.call('resolve', {'symbol': 'demo#_Dup'}))
            as Map)['declaration'],
        isNull,
      );
      for (final (symbol, file) in [
        ('demo/a#_Dup', 'lib/a.dart'),
        ('demo/b#_Dup', 'lib/b.dart'),
        ('demo/v1_2/c#_Dup', 'lib/v1.2/c.dart'),
      ]) {
        expect(
          at(await c.call('resolve', {'symbol': symbol}), [
            'declaration',
            'span',
            'file',
          ]),
          file,
        );
      }
      final decls =
          ((await c.call('declarations', {'file': 'lib/b.dart'}))
                  as Map)['declarations']
              as List;
      expect(
        [for (final d in decls) (d as Map)['symbol']],
        ['demo/b#_Dup', 'demo/b#_Dup.n'],
      );
      expect(
        at(await c.call('resolve', {'decl': 'package:demo/b.dart#_Dup'}), [
          'declaration',
          'span',
        ]),
        {'file': 'lib/b.dart', 'line': 2},
      );
      expect(
        at(await c.call('resolve', {'symbol': 'demo#Square'}), [
          'declaration',
          'kind',
        ]),
        'class',
      );
      expect(
        at(await c.call('resolve', {'symbol': 'dart:core#String.length'}), [
          'declaration',
          'kind',
        ]),
        'getter',
      );
      expect(
        (await c.call('isSubtype', {'type': 'demo#Square', 'of': 'demo#Shape'})
            as Map)['subtype'],
        isTrue,
      );
      expect(
        (await c.call('isSubtype', {'type': 'demo#Shape', 'of': 'demo#Square'})
            as Map)['subtype'],
        isFalse,
      );
      expect(
        (await c.call('isSubtype', {'type': 'demo#Shape', 'of': 'demo#Shape'})
            as Map)['subtype'],
        isTrue,
      );
      expect(
        (await c.call('typeOf', {'decl': 'package:demo/main.dart#title'})
            as Map)['type'],
        'dart:core#String',
      );
      expect(
        (await c.call('typeOf', {'decl': 'package:demo/a.dart#Square'})
            as Map)['type'],
        'demo#Square',
      );
    });
  });

  group('uiTree', () {
    test(
      'a class lists its constructor parameters and the fields they set',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Button {
  Button(this.label, {required this.onTap, String? hint}) : _hint = hint;
  final String label;
  final void Function() onTap;
  final String? _hint;
}
''',
          }),
        );
        final decls =
            (await c.call('declarations', {'file': 'lib/a.dart'})
                    as Map)['declarations']
                as List;
        expect(at(decls.first, ['params']), [
          {'name': 'label', 'index': 0, 'field': 'demo#Button.label'},
          {'name': 'onTap', 'field': 'demo#Button.onTap'},
          {'name': 'hint', 'default': lit(null)}, // optional, left out: null
        ]);
      },
    );

    test(
      'a subclass that only passes arguments builds its superclass with them',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Base {
  const Base({this.child, this.onPressed});
  final Object? child;
  final void Function()? onPressed;
  Object build() => this;
}
class Label { const Label(this.text); final String text; }
class Pill extends Base {
  Pill({required super.onPressed, required String label})
    : super(child: Label(label));
}
class Busy extends Base {
  Busy() : super(child: null);
  void tap() {}
}
class Tagged extends Base {
  Tagged(String label, {this.fade = false}) : super(child: Label(label));
  final bool fade;
}
''',
          }),
        );
        final tree = await c.tree('a.dart', 'Pill');
        expect(tree['symbol'], 'demo#Base');
        expect(at(tree, ['args', 'onPressed']), {
          't': 'expr',
          'source': 'onPressed',
          'param': 'onPressed',
        });
        expect(at(tree, ['args', 'child', 'symbol']), 'demo#Label');
        expect(at(tree, ['args', 'child', 'args', '0', 'param']), 'label');
        // A class with code of its own is not just its superclass.
        final busy =
            await c.call('uiTree', {'decl': 'package:demo/a.dart#Busy'}) as Map;
        expect(busy['tree'], isNull);
        // Fields its constructor sets don't change what it builds.
        final tagged = await c.tree('a.dart', 'Tagged');
        expect(tagged['symbol'], 'demo#Base');
        expect(at(tagged, ['args', 'child', 'args', '0', 'param']), 'label');
      },
    );

    test(
      'block bodies: early returns, locals, reassigned locals, switch',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': r'''
class Screen {
  bool loading = false;
  int mode = 0;
  Object build() {
    if (loading) return 'spinner';
    final title = 'Hello';
    var changed = 'a';
    changed = 'b';
    switch (mode) {
      case 1:
        return [title, changed];
      default:
        return title;
    }
  }
}
class Empty { void build() {} }
class NoBuild {}
''',
          }),
        );
        final tree = await c.tree('a.dart', 'Screen');
        expect(tree['t'], 'conditional');
        expect(tree['cond'], {
          'op': 'test',
          'value': {
            't': 'expr',
            'source': 'loading',
            'symbol': 'demo#Screen.loading',
            'decl': 'package:demo/a.dart#Screen.loading',
            'type': 'dart:core#bool',
          },
        });
        expect(tree['then'], lit('spinner'));
        final rest = tree['else'] as Map;
        expect(at(rest, ['cond', 'op']), 'eq');
        expect(at(rest, ['then', 'items']), [
          lit('Hello'), // the final local is inlined
          {
            't': 'expr',
            'source': 'changed',
            'type': 'dart:core#String',
          }, // reassigned: not inlined
        ]);
        expect(rest['else'], lit('Hello'));
        expect(await c.call('uiTree', {'decl': 'package:demo/a.dart#Empty'}), {
          'tree': null,
        });
        expect(
          await c.call('uiTree', {'decl': 'package:demo/a.dart#NoBuild'}),
          {'tree': null},
        );
      },
    );

    test('stateful widgets build through createState', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Page { _PageState createState() => _PageState(); }
class _PageState { String build() => 'state UI'; }
''',
        }),
      );
      expect(await c.tree('a.dart', 'Page'), lit('state UI'));
    });

    test(
      'private helpers are inlined with their arguments; recursion becomes a ref',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Item { Item(this.label, {this.child}); final String label; final Object? child; }
class Screen {
  Object build() => [_item('One'), _item('Two', child: _deep(0)), _loop()];
  Item _item(String label, {Object? child}) => Item(label, child: child);
  Object _deep(int n) => _deep(n + 1);
  Object _loop() => _loop();
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        expect(at(items[0], ['symbol']), 'demo#Item');
        expect(at(items[0], ['args', '0']), lit('One'));
        expect(at(items[1], ['args', '0']), lit('Two'));
        // _deep calls itself: inlined once, then a ref.
        expect(at(items[1], ['args', 'child', 't']), 'ref');
        expect(at(items[1], ['args', 'child', 'symbol']), 'demo#Screen._deep');
        expect(at(items[2], ['t']), 'ref');
      },
    );

    test(
      'strings: literals, adjacent strings, templates, non-English text',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': r'''
const base = '/api';
class Screen {
  String name = '';
  Object build() => [
    'Hello ' 'world',
    'Hi $name!',
    '${base}/x',
    '设置 — Paramètres',
    'a' '$name' 'b',
    '',
  ];
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        expect(items[0], lit('Hello world'));
        expect(at(items[1], ['t']), 'template');
        expect(at(items[1], ['parts', 0]), lit('Hi '));
        expect(at(items[1], ['parts', 1, 'symbol']), 'demo#Screen.name');
        expect(at(items[1], ['parts', 2]), lit('!'));
        expect(items[2], {
          't': 'template',
          'parts': [
            {'t': 'const', 'symbol': 'demo#base', 'value': lit('/api')},
            lit('/x'),
          ],
        });
        expect(items[3], lit('设置 — Paramètres'));
        expect(at(items[4], ['parts']), hasLength(3));
        expect(items[5], lit(''));
      },
    );

    test(
      'text values carry where they are written; numbers and parts do not',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/labels.dart': '''
abstract final class Labels {
  static const save = 'Save';
}
''',
            'lib/a.dart': r'''
import 'labels.dart';
class Screen {
  String name = '';
  Object build() => [
    'Hello '
        'world',
    'Hi $name!',
    Labels.save,
    3,
  ];
}
''',
          }),
        );
        final tree =
            (await c.raw('uiTree', {'decl': 'package:demo/a.dart#Screen'})
                as Map)['tree'];
        final items = at(tree, ['items']) as List;
        // Adjacent strings are one text, written where the first part starts.
        expect(items[0], {
          't': 'literal',
          'value': 'Hello world',
          'span': {'file': 'lib/a.dart', 'line': 5},
        });
        expect(at(items[1], ['span']), {'file': 'lib/a.dart', 'line': 7});
        expect(at(items[1], ['parts', 0]), lit('Hi '));
        // A constant: where it is declared (its folded value has no AST).
        expect(at(items[2], ['span']), {'file': 'lib/labels.dart', 'line': 2});
        expect(items[3], lit(3));
      },
    );

    test(
      'a local in a template keeps its name when its value is runtime',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': r'''
class Screen {
  List<String> ids = [];
  Object build() {
    final id = ids[0];
    const kind = 'note';
    return ['Note $id', '$kind $id'];
  }
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        expect(at(items[0], ['parts', 1, 'source']), 'id');
        expect(at(items[1], ['parts']), [
          lit('note '),
          {'t': 'expr', 'source': 'id', 'type': 'dart:core#String'},
        ]);
      },
    );

    test(
      'numbers: literals and constants; infinity stays a named constant',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
const big = 1e308 * 10;
class Screen { Object build() => [1, 2.5, -3, double.infinity, double.nan, big, 0x10]; }
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        expect(items.take(3), [lit(1), lit(2.5), lit(-3)]);
        expect(items[3], {
          't': 'const',
          'symbol': 'dart:core#double.infinity',
          'value': {'t': 'expr', 'source': 'double.infinity'},
        });
        expect(at(items[4], ['symbol']), 'dart:core#double.nan');
        expect(at(items[5], ['value', 't']), isNot('literal'));
        expect(items[6], lit(16));
      },
    );

    test(
      'collections: if, for, spread, null-aware, map().toList(), List.generate',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Row { Row(this.v); final Object v; }
class Screen {
  bool flag = true;
  List<String> names = [];
  Object build() => [
    if (flag) 'yes' else 'no',
    if (!flag) 'only',
    for (final n in names) Row(n),
    ...['x', 'y'],
    ...names.map((n) => Row(n)).toList(),
    List.generate(3, (i) => Row(i)),
    if (names case [final first]) Row(first),
    ?extra,
  ];
  Row? extra;
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        expect(at(items[0], ['t']), 'conditional');
        expect(at(items[0], ['else']), lit('no'));
        expect(at(items[1], ['cond', 'op']), 'not');
        expect(at(items[1], ['else']), isNull);
        expect(at(items[2], ['t']), 'repeat');
        expect(at(items[2], ['source', 'symbol']), 'demo#Screen.names');
        expect(at(items[2], ['item', 'symbol']), 'demo#Row');
        expect(items[3], lit('x'));
        expect(items[4], lit('y'));
        expect(at(items[5], ['t']), 'repeat');
        expect(at(items[5], ['item', 'args', '0', 'source']), 'n');
        expect(at(items[6], ['t']), 'repeat');
        expect(at(items[6], ['source']), lit(3));
        expect(at(items[7], ['t']), 'conditional');
        expect(at(items[7], ['source']), contains('case'));
        // `?extra` (Dart 3.8): the item, shown when it isn't null.
        expect(at(items[8], ['t']), 'conditional');
        expect(at(items[8], ['cond', 'op']), 'ne');
        expect(at(items[8], ['source']), 'extra != null');
        expect(at(items[8], ['then', 'symbol']), 'demo#Screen.extra');
        expect(at(items[8], ['else']), isNull);
      },
    );

    test(
      'cascade calls are modifiers; C-style loops repeat over a runtime source',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Bloc { void add(Object e) {} void close() {} Object? color; }
class Started {}
class Screen {
  List<String> xs = [];
  Object build() => [
    Bloc()..add(Started())..close(),
    Bloc()..color = 1,
    for (var i = 0; i < xs.length; i += 2) xs[i],
  ];
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        expect(at(items[0], ['symbol']), 'demo#Bloc');
        expect(
          [
            for (final m in at(items[0], ['modifiers']) as List)
              (m as Map)['symbol'],
          ],
          ['demo#Bloc.add', 'demo#Bloc.close'],
        );
        expect(
          at(items[0], ['modifiers', 0, 'args', '0', 'symbol']),
          'demo#Started',
        );
        expect(at(items[1], ['t']), 'opaque');
        expect(at(items[2], ['t']), 'repeat');
        expect(at(items[2], ['source']), {
          't': 'expr',
          'source': 'var i = 0; i < xs.length; i += 2',
        });
      },
    );

    test('a loop over a list by index reads its items; a function '
        'declared in a body sees the names around it', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Pill { Pill(this.label); final String label; }
class Screen {
  List<Pill> pills = [];
  Object build() {
    const shares = [10.0, 50.0];
    final choices = [Pill('Day'), Pill('Week')];
    Object row() => choices;
    return [
      for (var i = 0; i < shares.length; i++) shares[i].toInt(),
      for (var i = 0; i < pills.length; ++i) pills[i].label,
      for (var i = 0; i < pills.length; i++) i,
      row(),
    ];
  }
}
''',
        }),
      );
      final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
      expect(at(items[0], ['t']), 'repeat');
      expect(at(items[0], ['each']), 'shares[i]');
      expect(at(items[0], ['source', 'items', 1]), {
        't': 'literal',
        'value': 50.0,
      });
      expect(at(items[0], ['item', 'receiver']), {
        't': 'expr',
        'source': 'shares[i]',
        'type': 'dart:core#double',
        'each': 'shares[i]',
      });
      expect(at(items[1], ['source', 'symbol']), 'demo#Screen.pills');
      expect(at(items[1], ['item', 'symbol']), 'demo#Pill.label');
      expect(at(items[1], ['item', 'each']), 'pills[i]');
      // The index itself is a runtime value, not the item.
      expect(at(items[2], ['item', 'each']), isNull);
      expect(at(items[3], ['t']), 'list');
      expect(at(items[3], ['items', 0, 'symbol']), 'demo#Pill');
    });

    test('switch expressions and patterns become conditionals', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
sealed class S {}
class Loading extends S {}
class Done extends S { Done(this.n); final int n; }
class Screen {
  S state = Loading();
  Object build() => switch (state) {
    Loading() => 'spinner',
    Done(n: > 3) => 'many',
    _ => 'other',
  };
}
''',
        }),
      );
      final tree = await c.tree('a.dart', 'Screen');
      expect(at(tree, ['cond', 'op']), 'is');
      expect(at(tree, ['cond', 'type']), 'demo#Loading');
      expect(at(tree, ['then']), lit('spinner'));
      expect(
        at(tree, ['else', 'cond', 'op']),
        'is',
      ); // `Done(n: > 3)`: the type is the testable part
      expect(at(tree, ['else', 'else']), lit('other'));
    });

    test(
      'a list built step by step holds what its body adds, each under its ifs',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class W { const W(this.name); final String name; }
class Screen {
  bool beta = false;
  Object build() {
    final other = [const W('x')];
    other.add(const W('y'));
    final items = [const W('a')];
    if (beta) {
      items.add(const W('b'));
    } else {
      items.insert(0, const W('c'));
    }
    items.addAll([const W('d')]);
    return items;
  }
}
''',
          }),
        );
        final tree = await c.tree('a.dart', 'Screen');
        expect(tree['t'], 'list');
        final items = tree['items'] as List;
        expect(items, hasLength(4)); // not `other`'s additions
        expect(at(items, [0, 'args', '0']), lit('a'));
        expect(at(items, [1, 't']), 'conditional');
        expect(at(items, [1, 'then', 'args', '0']), lit('b'));
        expect(at(items, [1, 'else']), isNull);
        expect(at(items, [2, 'cond', 'op']), 'not');
        expect(at(items, [2, 'then', 'args', '0']), lit('c'));
        expect(at(items, [2, 'span', 'line']), 8);
        expect(at(items, [3, 'args', '0']), lit('d'));
      },
    );

    test('a reassigned list is a runtime value, adds or not', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class W { const W(this.name); final String name; }
class Screen {
  bool beta = false;
  Object build() {
    var items = [const W('a')];
    if (beta) items = [];
    items.add(const W('b'));
    return items;
  }
}
''',
        }),
      );
      final tree = await c.tree('a.dart', 'Screen');
      expect(tree['t'], 'expr');
    });

    test(
      'a list of widgets indexed at runtime is all its items; data is not',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class W { const W(this.name); final String name; }
class Screen {
  static const pages = [W('a'), W('b')];
  static const ids = ['x', 'y'];
  int i = 0;
  // A non-constant write: i is not a closed set of values, so pages[i] stays
  // every widget (narrows only a field written as constants).
  void set(int n) { i = n; }
  Object build() => [pages[i], pages[1], pages[5], ids[i], <W>[][i]];
}
''',
          }),
        );
        final tree = await c.tree('a.dart', 'Screen');
        final items = tree['items'] as List;
        expect(at(items, [0, 't']), 'list');
        expect(at(items, [0, 'items']), hasLength(2));
        expect(at(items, [1, 'args', '0']), lit('b'));
        expect(at(items, [2, 't']), 'expr'); // out of range
        expect(at(items, [3, 't']), 'expr'); // data
        expect(at(items, [4, 't']), 'expr'); // empty
      },
    );

    test('a field written as constants picks those map entries', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class W { const W(this.name); final String name; }
class Ids { static const a = 'A'; static const b = 'B'; static const c = 'C'; }
class Screen {
  String page = Ids.a;
  void showB() => page = Ids.b;
  Object build() {
    final pages = {Ids.a: W('a'), Ids.b: W('b'), Ids.c: W('c')};
    return [
      pages[page],
      pages.entries.firstWhere((e) => e.key == page).value,
      pages.entries.firstWhere((e) {
        if (e.key == page) return true;
        return false;
      }).value,
    ];
  }
}
''',
        }),
      );
      final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
      for (final node in items) {
        final branch = node as Map;
        expect(branch['t'], 'conditional');
        expect(branch['source'], "page == 'A'");
        expect(at(branch, ['then', 'args', '0']), lit('a'));
        expect(at(branch, ['cond', 'right', 'source']), 'page');
        final next = at(branch, ['else']) as Map;
        expect(next['source'], "page == 'B'");
        expect(at(next, ['then', 'args', '0']), lit('b'));
        expect(next['else'], isNull); // 'C' is never written
      }
    });

    test('a field index with one constant value is that list item', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class W { const W(this.name); final String name; }
class Screen {
  static const pages = [W('a'), W('b')];
  int i = 0;
  void zero() => i = 0;
  Object build() => pages[i];
}
''',
        }),
      );
      final tree = await c.tree('a.dart', 'Screen');
      expect(tree['t'], 'conditional');
      expect(tree['source'], 'i == 0');
      expect(at(tree, ['then', 'args', '0']), lit('a'));
      expect(tree['else'], isNull);
    });

    test('a loop names its variable, and marks where it is read', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Item { const Item(this.label); final String label; }
class W { const W(this.text, [this.onTap]); final String text; final void Function()? onTap; }
class Screen {
  static const items = [Item('a'), Item('b')];
  static const names = ['x', 'y'];
  final Item other = const Item('o');
  Object build() => [
    for (final item in items) W(item.label, () => print(item.label)),
    ...names.map((n) => W(n)),
    for (var i = 0; i < 2; i++) W(other.label),
  ];
}
''',
        }),
      );
      final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
      // `for (final item in items)`: the source is the constant list.
      expect(at(items, [0, 'each']), 'item');
      expect(at(items, [0, 'source', 't']), 'const');
      expect(at(items, [0, 'item', 'args', '0']), {
        't': 'expr',
        'source': 'item.label',
        'symbol': 'demo#Item.label',
        'decl': 'package:demo/a.dart#Item.label',
        'type': 'dart:core#String',
        'each': 'item',
      });
      // Inside a handler too, for the engine to trace each item's.
      expect(at(items, [0, 'item', 'args', '1', 't']), 'closure');
      // `.map((n) => …)`: the parameter is the variable; read whole.
      expect(at(items, [1, 'each']), 'n');
      expect(at(items, [1, 'item', 'args', '0', 'each']), 'n');
      expect(at(items, [1, 'item', 'args', '0', 'source']), 'n');
      // A counting loop has no variable; other objects' fields are not marked.
      expect(at(items, [2, 'each']), isNull);
      expect(at(items, [2, 'item', 'args', '0', 'each']), isNull);
    });

    test('an entry of a loop item by a constant key, and calling it', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class W { const W(this.text, [this.onTap]); final Object? text; final void Function()? onTap; }
class Screen {
  final List<Map<String, dynamic>> menu = [];
  Object build() => [
    for (final m in menu) W(m['title'], () => m['onTap']()),
    for (final m in menu) W(m['count'], () { m['count'] = 0; }),
    for (final m in menu) W(m[m['k']]),
  ];
}
''',
        }),
      );
      final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
      expect(at(items, [0, 'item', 'args', '0']), {
        't': 'expr',
        'source': "m['title']",
        'each': 'm',
        'key': 'title',
      });
      // Calling the entry: a call of that value, the value its receiver.
      final tap = at(items, [0, 'item', 'args', '1', 'returns', 0]) as Map;
      expect(tap['symbol'], 'dart:core#Function.call');
      expect(at(tap, ['receiver', 'key']), 'onTap');
      // An entry the loop writes changes, and a key that isn't a constant
      // isn't one entry: both runtime values.
      expect(at(items, [1, 'item', 'args', '0', 'key']), isNull);
      expect(at(items, [1, 'item', 'args', '0', 'each']), isNull);
      expect(at(items, [2, 'item', 'args', '0', 'key']), isNull);
      final calls = await c.calls(
        at(items, [0, 'item', 'args', '1', 'handle']) as String,
      );
      expect(at(calls, [0, 'call', 'symbol']), 'dart:core#Function.call');
    });

    test(
      'an enum value is its constructor call, at the line it is written',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/sort.dart': '''
enum Sort {
  newest('Newest', hint: 'n'),
  oldest('Oldest', hint: 'o');

  const Sort(this.label, {required this.hint});
  final String label;
  final String hint;
}
''',
            'lib/a.dart': '''
import 'sort.dart';
class Screen {
  Object build() => Sort.values;
}
''',
          }),
        );
        // Raw: text values keep their places.
        final result =
            await c.raw('uiTree', {'decl': 'package:demo/a.dart#Screen'})
                as Map;
        final tree = result['tree'] as Map;
        expect(tree['t'], 'const');
        final values = at(tree, ['value', 'items']) as List;
        expect(values, hasLength(2));
        expect(at(values, [1, 'symbol']), 'demo#Sort.oldest');
        final oldest = at(values, [1, 'value']);
        expect(at(oldest, ['symbol']), 'demo#Sort');
        // Written in another file: the place is still where the value is.
        expect(at(oldest, ['span']), {'file': 'lib/sort.dart', 'line': 3});
        expect(at(oldest, ['args', '0', 'value']), 'Oldest');
        expect(at(oldest, ['args', '0', 'span', 'line']), 3);
        expect(at(oldest, ['args', 'hint', 'value']), 'o');
      },
    );

    test(
      'an indexed widget list keeps items chosen by a test, and lists chosen by one',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class W { const W(this.name); final String name; }
class Flags { static const bool beta = true; }
class Screen {
  int i = 0;
  Object build() {
    final mixed = [const W('a'), Flags.beta ? const W('b') : const W('c')];
    final chosen = Flags.beta ? [const W('d'), const W('e')] : [const W('f')];
    return [mixed[i], chosen[i], chosen[0]];
  }
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        // i is only ever 0, so mixed[i] is that item, not the whole list.
        expect(at(items, [0, 't']), 'conditional');
        expect(at(items, [0, 'source']), 'i == 0');
        expect(at(items, [0, 'then', 'args', '0']), lit('a'));
        // Each side's list (the engine drops the side a constant rules out).
        expect(at(items, [1, 't']), 'conditional');
        expect(at(items, [1, 'then', 'items']), hasLength(2));
        expect(at(items, [1, 'else', 'items']), hasLength(1));
        expect(at(items, [2, 'then', 'args', '0']), lit('d'));
        expect(at(items, [2, 'else', 'args', '0']), lit('f'));
      },
    );

    test(
      'a constant that depends on the build is not folded, also through others',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
const bool release = bool.fromEnvironment('dart.vm.product');
const bool debug = !release;
const bool beta = true;
class Screen {
  Object build() => [debug, beta];
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        expect(at(items, [0, 'value', 't']), 'expr');
        expect(at(items, [1, 'value']), lit(true));
      },
    );

    test(
      'a call of a function parameter reads the parameter, or what a bound one returns',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class W { const W(this.child); final Object? child; }
Object sheet({required Object Function(int) builder}) => W(builder(1));
Object _local(Object Function() make) => W(make());
class Screen {
  Object build() => _local(() => const W('inner'));
}
''',
          }),
        );
        final sheet = await c.tree('a.dart', 'sheet');
        expect(at(sheet, ['args', '0']), {
          't': 'expr',
          'source': 'builder(1)',
          'type': 'dart:core#Object',
          'param': 'builder',
        });
        // Inlined with its argument bound: the function's own result.
        final tree = await c.tree('a.dart', 'Screen');
        expect(at(tree, ['args', '0', 'symbol']), 'demo#W');
        expect(at(tree, ['args', '0', 'args', '0']), lit('inner'));
      },
    );

    test('unknown syntax is kept as opaque, never dropped', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Screen {
  List<int> xs = [];
  Object build() {
    for (final x in xs) {
      if (x > 1) return x;
    }
    return 0;
  }
}
''',
        }),
      );
      final tree = await c.tree('a.dart', 'Screen');
      expect(tree['t'], 'opaque');
      expect(tree['source'], startsWith('for (final x in xs)'));
      expect(tree['span'], {'file': 'lib/a.dart', 'line': 4});
    });
  });

  group('constValue', () {
    test(
      'folds constants, keeps structure of unchanging globals, never folds fromEnvironment',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': r'''
class Routes { static const base = '/app'; static const home = '$base/home'; }
const flag = bool.fromEnvironment('FLAG');
final table = {'/': 'home', '/x': Routes.home};
var mutable = 1;
var unwritten = 2;
String get computed => 'c';
class Page { static var info = Routes.base; static var count = 0; }
class Router { late final routes = ['/a', Routes.base]; final int size; var open = '/x'; var last = '/y'; var mode = 'push'; var tab = 0; Router(this.size, this.mode) : tab = 1; }
class Texts { static const _en = {'ok': 'OK'}; static const all = {'en': _en}; }
''',
            'lib/b.dart': '''
import 'a.dart';
void bump(Router r) { mutable = 2; Page.count++; r.last = '/z'; }
''',
          }),
        );
        Future<Object?> value(String name) async =>
            (await c.call('constValue', {'decl': 'package:demo/a.dart#$name'})
                as Map)['value'];
        expect(await value('Routes.home'), {
          't': 'const',
          'symbol': 'demo#Routes.home',
          'value': lit('/app/home'),
        });
        expect(await value('flag'), {
          't': 'const',
          'symbol': 'demo#flag',
          'value': {'t': 'expr', 'source': 'flag'},
        });
        expect(at(await value('table'), ['value', 'entries', 1, 'value']), {
          't': 'const',
          'symbol': 'demo#Routes.home',
          'value': lit('/app/home'),
        });
        // A global no app file assigns to is as good as final; one that is
        // assigned anywhere (another file, `++`) is a runtime value.
        expect(at(await value('mutable'), ['t']), 'expr');
        expect(at(await value('Page.count'), ['t']), 'expr');
        expect(await value('unwritten'), {
          't': 'const',
          'symbol': 'demo#unwritten',
          'value': lit(2),
        });
        expect(at(await value('Page.info'), ['value', 'value']), lit('/app'));
        expect(await value('computed'), lit('c'));
        // A final instance field's initializer is every instance's value, and
        // so is an app field's no code sets. A field set by the
        // constructor (`this.mode`, `: tab = 1`) or assigned anywhere is a
        // runtime value.
        expect(
          at(await value('Router.routes'), ['value', 'items', 0]),
          lit('/a'),
        );
        expect(at(await value('Router.size'), ['t']), 'expr');
        expect(at(await value('Router.open'), ['value']), lit('/x'));
        expect(at(await value('Router.last'), ['t']), 'expr');
        expect(at(await value('Router.mode'), ['t']), 'expr');
        expect(at(await value('Router.tab'), ['t']), 'expr');
        // A constant map keeps where each entry is written, also through another
        // constant of the same file.
        expect(
          at(
            (await c.raw('constValue', {
                  'decl': 'package:demo/a.dart#Texts.all',
                })
                as Map)['value'],
            ['value', 'entries', 0, 'value', 'value', 'entries', 0, 'value'],
          ),
          {
            't': 'literal',
            'value': 'OK',
            'span': {'file': 'lib/a.dart', 'line': 9},
          },
        );
      },
    );
  });

  group('calls', () {
    test('a named constructor handle walks that constructor', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class M {
  M(this.v);
  M.compose(int a) : v = a { print(a); }
  final int v;
}
''',
        }),
      );
      final calls = await c.calls('package:demo/a.dart#M.compose');
      expect(at(calls.single, ['call', 'symbol']), 'dart:core#print');
    });

    test('a call of a function field is that field, however it is written '
        '', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Box {
  Box(this.onTap, this.onAny);
  final void Function()? onTap;
  final Function? onAny;

  void run() {
    onTap!();
    (onTap)!();
    onTap?.call();
    onTap!.call();
    onAny!();
  }
}
''',
        }),
      );
      final calls = await c.calls('package:demo/a.dart#Box.run');
      expect(
        [
          for (final call in calls) at(call, ['call', 'symbol']),
        ],
        [
          'demo#Box.onTap',
          'demo#Box.onTap',
          'demo#Box.onTap',
          'demo#Box.onTap',
          'demo#Box.onAny',
        ],
      );
      expect(
        [
          for (final call in calls) at(call, ['call', 'span', 'line']),
        ],
        [7, 8, 9, 10, 11],
      );
    });

    test('a call in a pattern declaration, a yield or a labeled statement '
        'is listed', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
(int, int) pair() => (1, 2);
int one() => 1;

Iterable<int> run() sync* {
  final (a, b) = pair();
  yield one();
  outer:
  for (final x in [a, b]) {
    if (x > 1) break outer;
    print(x);
  }
}
''',
        }),
      );
      final calls = await c.calls('package:demo/a.dart#run');
      expect(
        [
          for (final call in calls) at(call, ['call', 'symbol']),
        ],
        ['demo#pair', 'demo#one', 'dart:core#print'],
      );
    });

    test('an awaited value is what the awaited call gives', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
Future<String> first() async => 'home';
void start(String page) {}

Future<void> run() async {
  final page = await first();
  start(page);
  start(await first());
}
''',
        }),
      );
      final calls = await c.calls('package:demo/a.dart#run');
      expect(
        [
          for (final call in calls)
            if (at(call, ['call', 'symbol']) == 'demo#start')
              at(call, ['call', 'args', '0', 'symbol']),
        ],
        ['demo#first', 'demo#first'],
      );
    });

    test('each condition around a call says where its test is', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
void f(bool a, bool b) {
  if (a) {
    print(1);
  } else if (b &&
      a) {
    print(2);
  }
}
''',
        }),
      );
      final calls =
          await c.raw('calls', {'closure': 'package:demo/a.dart#f'}) as Map;
      final list = calls['calls'] as List;
      expect(at(list[0], ['conditions', 0, 'span']), {
        'file': 'lib/a.dart',
        'line': 2,
      });
      // The else side keeps the test's line; `b && a` is one test, where it starts.
      expect(
        [
          for (final cond in at(list[1], ['conditions']) as List)
            at(cond, ['span', 'line']),
        ],
        [2, 4],
      );
    });

    test(
      'parameters of named functions are marked; closure parameters are not',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
void show(String text, {int times = 1}) {
  print(text);
  [1].forEach((n) => print(n));
}
''',
          }),
        );
        final calls = await c.calls('package:demo/a.dart#show');
        expect(at(calls[0], ['call', 'args', '0']), {
          't': 'expr',
          'source': 'text',
          'type': 'dart:core#String',
          'param': 'text',
        });
        final decls =
            (await c.call('declarations', {'file': 'lib/a.dart'})
                    as Map)['declarations']
                as List;
        expect(at(decls.single, ['params']), [
          {'name': 'text', 'index': 0},
          {
            'name': 'times',
            'default': {'t': 'literal', 'value': 1},
          },
        ]);
        final closure = at(calls[1], ['call', 'args', '0', 'handle']) as String;
        final inner = await c.calls(closure);
        expect(at(inner[0], ['call', 'args', '0', 'param']), isNull);
      },
    );

    test(
      'conditions: if/else, early return, &&, ternary, switch default; catch is marked',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Api { void a() {} void b() {} void c() {} void d() {} void e() {} void f() {} void g() {} }
class Screen {
  final api = Api();
  bool ok = true;
  int mode = 0;
  void handler() {
    if (!ok) return;
    api.a();
    if (mode == 1) { api.b(); } else { api.c(); }
    ok && mode > 2 ? api.d() : null;
    switch (mode) { case 1: api.e(); default: api.f(); }
    try { api.g(); } catch (_) { api.a(); }
  }
}
''',
          }),
        );
        final calls = await c.calls('package:demo/a.dart#Screen.handler');
        String describe(Object? call) {
          final m = call as Map;
          final conds = jsonEncode(
            m['conditions'],
          ).replaceAll(RegExp(r'"decl":"[^"]*",?'), '');
          return '${at(m, ['call', 'symbol'])} ${m['in_catch'] ?? ''} $conds';
        }

        final described = calls.map(describe).toList();
        expect(described, hasLength(8));
        expect(
          described[0],
          startsWith('demo#Api.a  [{"op":"test"'),
        ); // after `if (!ok) return;`
        expect(described[1], contains('"op":"eq"'));
        expect(
          described[2],
          contains('"op":"ne"'),
        ); // else of `mode == 1`, simplified
        expect(described[3], contains('"op":"and"'));
        expect(described[4], startsWith('demo#Api.e'));
        expect(
          described[5],
          allOf(startsWith('demo#Api.f'), contains('"op":"ne"')),
        ); // default
        expect(described[6], startsWith('demo#Api.g '));
        expect(described[7], startsWith('demo#Api.a true'));
      },
    );

    test(
      'receivers and arguments come first; closures are not entered; cascades keep the receiver',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Box { Box of() => this; void put(Object o) {} void later(void Function() f) {} }
class Screen {
  final box = Box();
  String name() => 'n';
  void handler() {
    box.of().put(name());
    box.later(() => box.put(1));
    box..put(2)..put(3);
  }
}
''',
          }),
        );
        final symbols = [
          for (final call in await c.calls(
            'package:demo/a.dart#Screen.handler',
          ))
            at(call, ['call', 'symbol']),
        ];
        expect(symbols, [
          'demo#Box.of',
          'demo#Screen.name',
          'demo#Box.put',
          'demo#Box.later',
          'demo#Box.put',
          'demo#Box.put',
        ]);
        final cascade = await c.calls('package:demo/a.dart#Screen.handler');
        expect(at(cascade[4], ['call', 'receiver', 'source']), 'box');
      },
    );

    test(
      'a class handle walks its constructors; type arguments are kept',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Base { Base(Object o); void on<T>(void Function(T) f) {} }
class Event {}
class Machine extends Base {
  Machine() : super(Event()) { on<Event>(_handle); }
  void _handle(Event e) {}
}
''',
          }),
        );
        final calls = await c.calls('package:demo/a.dart#Machine');
        expect(calls, hasLength(1));
        expect(at(calls[0], ['call', 'symbol']), 'demo#Base.on');
        expect(at(calls[0], ['call', 'type_args']), ['demo#Event']);
        expect(
          at(calls[0], ['call', 'args', '0', 'handle']),
          'package:demo/a.dart#Machine._handle',
        );
      },
    );

    test(
      'closures inside inlined helpers keep their arguments apart',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Nav { void go(String to) {} }
class Tile { Tile(this.onTap); final void Function() onTap; }
class Screen {
  final nav = Nav();
  Object build() => [_tile('/a'), _tile('/b')];
  Tile _tile(String to) => Tile(() => nav.go(to));
}
''',
          }),
        );
        final items = (await c.tree('a.dart', 'Screen'))['items'] as List;
        final a = at(items[0], ['args', '0', 'handle'])! as String;
        final b = at(items[1], ['args', '0', 'handle'])! as String;
        expect(a, isNot(b));
        expect(at((await c.calls(a)).single, ['call', 'args', '0']), lit('/a'));
        expect(at((await c.calls(b)).single, ['call', 'args', '0']), lit('/b'));
      },
    );

    test('a tear-off of a local function is its closure', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Nav { void go(String to) {} }
class Button { Button(this.onTap); final void Function() onTap; }
class Screen {
  final nav = Nav();
  Object build() {
    final to = '/next';
    void open() => nav.go(to);
    return Button(open);
  }
}
''',
        }),
      );
      final closure =
          at(await c.tree('a.dart', 'Screen'), ['args', '0']) as Map;
      expect(closure['handle'], 'closure:lib/a.dart:7:14');
      expect(closure.containsKey('symbol'), isFalse);
      final calls = await c.calls(closure['handle'] as String);
      expect(at(calls.single, ['call', 'args', '0']), lit('/next'));
    });

    test('unknown handles are errors', () async {
      final c = await Client.open(tempProject({'lib/a.dart': 'class A {}\n'}));
      for (final h in [
        'closure:lib/a.dart:1:1',
        'closure:lib/zz.dart:1:1',
        'package:demo/a.dart#Nope',
        'nonsense',
      ]) {
        await expectLater(c.calls(h), throwsA(anything), reason: h);
      }
    });
  });

  group('state', () {
    test('an optional parameter left out defaults to null', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Card {
  const Card({required this.child, this.onTap, this.radius = 18});
  final Object child;
  final void Function()? onTap;
  final double radius;
}
''',
        }),
      );
      final decls =
          (await c.call('declarations', {'file': 'lib/a.dart'})
                  as Map)['declarations']
              as List;
      final card = decls.firstWhere((d) => (d as Map)['symbol'] == 'demo#Card');
      final params = {
        for (final p in (card as Map)['params'] as List)
          (p as Map)['name']: p['default'],
      };
      expect(params['child'], isNull); // required: no default
      expect(params['onTap'], lit(null)); // left out: null
      expect(params['radius'], lit(18));
    });

    test(
      'writes to app fields are listed as sets; reads and locals are not',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class Box { Object? value; }
class Screen {
  bool _missing = false;
  int _count = 0;
  final open = Box();
  final _items = <int>[0];
  void handler(bool ok) {
    var local = 1;
    local = 2;
    if (!ok) { _missing = true; return; }
    _count++;
    open.value = !(open.value == true);
    _items[0] = local;
  }
}
''',
          }),
        );
        final calls = await c.calls('package:demo/a.dart#Screen.handler');
        final sets = [
          for (final m in calls.cast<Map<String, Object?>>())
            if (m['set'] == true)
              '${at(m, ['call', 'symbol'])} ${jsonEncode(at(m, ['call', 'args', 'value']))} ${(m['conditions'] as List).length}',
        ];
        expect(sets, [
          'demo#Screen._missing {"t":"literal","value":true} 1',
          'demo#Screen._count {"t":"expr","source":"_count++"} 1',
          startsWith('demo#Screen.open '),
          startsWith('demo#Screen._items '),
        ]);
      },
    );

    test(
      'a private field set one way only reads as that value; one set two ways does not',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/a.dart': '''
class W { W(this.child); final Object child; }
class Swap {
  Swap(this.widget);
  final W widget;
  late Object _child;
  Object _other = 'a';
  void initState() { _child = widget.child; }
  void later() { _other = 'b'; }
  Object build() => [_child, _other];
}
''',
          }),
        );
        final tree = await c.tree('a.dart', 'Swap');
        final items = (tree['items'] ?? at(tree, ['returns'])) as List?;
        final json = jsonEncode(items ?? tree);
        expect(json, contains('"symbol":"demo#W.child"'));
        expect(json, contains('"symbol":"demo#Swap._other"'));
      },
    );

    test('a .value read says which app field holds the notifier', () async {
      final c = await Client.open(
        tempProject({
          'lib/a.dart': '''
class Box { Object? value; }
class Screen {
  final feedback = Box();
  Object build() => [feedback.value];
}
''',
        }),
      );
      final json = jsonEncode(await c.tree('a.dart', 'Screen'));
      expect(json, contains('"notifier":"demo#Screen.feedback"'));
    });

    test(
      'a read of the app enum\'s own getter carries its receiver; fields do not',
      () async {
        final c = await Client.open(
          tempProject({
            'lib/topic.dart': '''
enum Topic {
  billing('b');
  const Topic(this.code);
  final String code;
  String get heading => switch (this) { Topic.billing => 'Billing' };
}
''',
            'lib/a.dart': '''
import 'topic.dart';
class Page {
  Page(this.topic);
  final Topic topic;
  Object build() => [Topic.billing.heading, topic.heading, topic.code];
}
''',
          }),
        );
        final tree = await c.tree('a.dart', 'Page');
        final reads = [
          for (final i in (tree['items'] ?? at(tree, ['returns'])) as List)
            i as Map,
        ];
        expect(at(reads[0], ['receiver', 'symbol']), 'demo#Topic.billing');
        expect(at(reads[1], ['receiver', 'symbol']), 'demo#Page.topic');
        expect(reads[2].containsKey('receiver'), isFalse);
      },
    );
  });

  test('strings: where a literal goes', () async {
    final c = await Client.open(
      tempProject({
        'lib/a.dart': r'''
class Hours {
  static const closed = 'Closed for the night';
  static const questions = ['What is 2 + 2?', 'What is 3 + 3?'];
  late String _error;
  void fail() {
    try {
      throw UnsupportedError(toString());
    } catch (_) {
      _error = 'Could not save';
    }
  }
}
void show(String text) => text;
void load() {
  print('loading');
  final url = 'https://example.com/help';
  Uri.parse(url);
  RegExp(r'\d{4}-\d{2}-\d{2}');
  final body = {'id': 1};
  show(Hours.closed);
  assert(true, 'must be set');
  throw 'bad state';
}
''',
      }),
    );
    final decls =
        (await c.call('declarations', {'file': 'lib/a.dart'})
                as Map)['declarations']
            as List;
    final out = <String, Object?>{};
    for (final d in decls) {
      final decl = d as Map;
      final strings =
          (await c.raw('strings', {'decl': decl['decl'] as String})
                  as Map)['strings']
              as List;
      if (strings.isEmpty) continue;
      out['${decl['kind']} ${decl['symbol']}'] = [
        for (final s in strings)
          {
            'value': (s as Map)['value'],
            'to': [
              for (final t in s['to'] as List)
                {...(t as Map), if (t['decl'] != null) 'decl': 'app'},
            ],
          },
      ];
    }
    expect(out, {
      'field demo#Hours.closed': [
        {
          'value': {
            't': 'literal',
            'value': 'Closed for the night',
            'span': {'file': 'lib/a.dart', 'line': 2},
          },
          'to': [
            {'kind': 'arg', 'symbol': 'demo#show', 'decl': 'app', 'name': '0'},
          ],
        },
      ],
      'field demo#Hours.questions': [
        {
          'value': {
            't': 'literal',
            'value': 'What is 2 + 2?',
            'span': {'file': 'lib/a.dart', 'line': 3},
          },
          'to': [
            {'kind': 'field', 'symbol': 'demo#Hours.questions'},
          ],
        },
        {
          'value': {
            't': 'literal',
            'value': 'What is 3 + 3?',
            'span': {'file': 'lib/a.dart', 'line': 3},
          },
          'to': [
            {'kind': 'field', 'symbol': 'demo#Hours.questions'},
          ],
        },
      ],
      'method demo#Hours.fail': [
        {
          'value': {
            't': 'literal',
            'value': 'Could not save',
            'span': {'file': 'lib/a.dart', 'line': 9},
          },
          'to': [
            {'kind': 'field', 'symbol': 'demo#Hours._error'},
          ],
        },
      ],
      'function demo#load': [
        {
          'value': {
            't': 'literal',
            'value': 'loading',
            'span': {'file': 'lib/a.dart', 'line': 15},
          },
          'to': [
            {
              'kind': 'arg',
              'symbol': 'dart:core#print',
              'decl': null,
              'name': '0',
            },
          ],
        },
        {
          'value': {
            't': 'literal',
            'value': 'https://example.com/help',
            'span': {'file': 'lib/a.dart', 'line': 16},
          },
          'to': [
            {
              'kind': 'arg',
              'symbol': 'dart:core#Uri.parse',
              'decl': null,
              'name': '0',
            },
          ],
        },
        {
          'value': {
            't': 'literal',
            'value': r'\d{4}-\d{2}-\d{2}',
            'span': {'file': 'lib/a.dart', 'line': 18},
          },
          'to': [
            {
              'kind': 'arg',
              'symbol': 'dart:core#RegExp',
              'decl': null,
              'name': '0',
            },
          ],
        },
        {
          'value': {
            't': 'literal',
            'value': 'id',
            'span': {'file': 'lib/a.dart', 'line': 19},
          },
          'to': [
            {'kind': 'key'},
          ],
        },
        {
          'value': {
            't': 'literal',
            'value': 'must be set',
            'span': {'file': 'lib/a.dart', 'line': 21},
          },
          'to': [
            {'kind': 'assert'},
          ],
        },
        {
          'value': {
            't': 'literal',
            'value': 'bad state',
            'span': {'file': 'lib/a.dart', 'line': 22},
          },
          'to': [
            {'kind': 'throw'},
          ],
        },
      ],
    });
  });

  test(
    'the same requests give byte-identical answers in a new session',
    () async {
      final dir = tempProject({
        'lib/a.dart':
            "class S { Object build() => ['x', for (final i in [1]) i]; }\n",
      });
      Future<String> run() async {
        final c = await Client.open(dir);
        return jsonEncode([
          await c.call('files'),
          await c.call('declarations', {'file': 'lib/a.dart'}),
          await c.call('uiTree', {'decl': 'package:demo/a.dart#S'}),
          await c.call('diagnostics'),
        ]);
      }

      expect(await run(), await run());
    },
  );
}
