import 'dart:convert';
import 'dart:io';

import 'package:helpwright_dart_helper/helpwright_dart_helper.dart';
import 'package:test/test.dart';

/// The shared example that the TypeScript schema tests also validate.
const examplePath = '../../schemas/v1/examples/ncm.json';

const file = 'lib/features/auth/login_screen.dart';
Span at(int line) => Span(file, line);

String flutter(String path, String name) => 'package:flutter/src/$path#$name';

Invoke text(Ncm value, int line, [Map<String, Ncm> more = const {}]) => Invoke(
  symbol: 'flutter#Text',
  decl: flutter('widgets/text.dart', 'Text'),
  args: {'0': value, ...more},
  span: at(line),
);

Expr l10n(String key) => Expr(
  'context.l10n.$key',
  symbol: 'shoply#AppLocalizations.$key',
  decl: 'package:shoply/l10n/app_localizations.dart#AppLocalizations.$key',
  type: 'dart:core#String',
);

/// A LoginScreen tree, built with the Dart types.
final loginTree = Invoke(
  symbol: 'flutter#Scaffold',
  decl: flutter('material/scaffold.dart', 'Scaffold'),
  span: at(4),
  args: {
    'appBar': Invoke(
      symbol: 'flutter#AppBar',
      decl: flutter('material/app_bar.dart', 'AppBar'),
      args: {'title': text(l10n('signIn'), 5)},
      span: at(5),
    ),
    'body': Invoke(
      symbol: 'flutter#Column',
      decl: flutter('widgets/basic.dart', 'Column'),
      span: at(6),
      args: {
        'children': NcmList([
          Invoke(
            symbol: 'shoply#EmailField',
            decl: 'package:shoply/widgets/email_field.dart#EmailField',
            args: {},
            span: at(7),
          ),
          Conditional(
            const Not(Truthy(Const('flutter#kIsWeb', Literal(false)))),
            '!kIsWeb',
            Invoke(
              symbol: 'shoply#PrimaryButton',
              decl: 'package:shoply/widgets/primary_button.dart#PrimaryButton',
              span: at(9),
              args: {
                'label': l10n('forgotPassword'),
                'onTap': Closure(
                  handle: 'closure:$file:11',
                  params: [],
                  returns: [
                    Invoke(
                      symbol: 'go_router#GoRouterHelper.push',
                      decl:
                          'package:go_router/src/misc/extensions.dart#GoRouterHelper.push',
                      receiver: const Expr(
                        'context',
                        type: 'flutter#BuildContext',
                      ),
                      args: {
                        '0': const Const(
                          'shoply#Routes.forgot',
                          Literal('/forgot-password'),
                        ),
                      },
                      span: at(11),
                    ),
                  ],
                ),
                'style': NcmMap([
                  (Literal('tone'), Literal('primary'), at(12)),
                ]),
              },
            ),
            null,
            at(8),
          ),
          Repeat(
            const Expr('recentEmails', type: 'dart:core#List'),
            text(
              const Template([
                Literal('Use '),
                Expr('email', type: 'dart:core#String'),
              ]),
              14,
              {'maxLines': const Literal(1)},
            ),
            at(13),
          ),
          Ref('shoply#_LoginScreenState._footer', null, at(16)),
          Opaque('...extraWidgets.whereType<Widget>()', at(17)),
        ]),
      },
    ),
  },
);

void main() {
  test('NCM JSON matches the shared contract example', () {
    final example = jsonDecode(File(examplePath).readAsStringSync());
    final produced = jsonDecode(jsonEncode({'tree': loginTree.toJson()}));
    expect(produced, example);
  });

  test('conditions cover every operator', () {
    const value = Expr('state', type: 'shoply#AuthState');
    final cond = Junction('or', [
      const TypeTest(value, 'shoply#SignedOut', negated: true),
      const Compare('ne', Literal(1), Literal(2)),
    ]);
    expect(cond.toJson(), {
      'op': 'or',
      'args': [
        {
          'op': 'is_not',
          'value': {'t': 'expr', 'source': 'state', 'type': 'shoply#AuthState'},
          'type': 'shoply#SignedOut',
        },
        {
          'op': 'ne',
          'left': {'t': 'literal', 'value': 1},
          'right': {'t': 'literal', 'value': 2},
        },
      ],
    });
  });

  test('optional fields are omitted, required nullable ones are null', () {
    final invoke = Invoke(
      symbol: 'flutter#Text',
      decl: null,
      args: {},
      span: at(1),
    ).toJson();
    expect(invoke.containsKey('receiver'), isFalse);
    expect(invoke.containsKey('modifiers'), isFalse);
    expect(invoke['decl'], isNull);
    expect(invoke.containsKey('decl'), isTrue);
  });
}
