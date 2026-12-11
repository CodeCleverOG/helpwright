/// Normalized Code Model (NCM): what the helper returns for UI and handler
/// code. Mirrors the contract in `packages/core/src/schemas/ncm.ts` and
/// `schemas/v1/ncm.json`; `test/ncm_test.dart` checks the JSON matches the
/// shared example `schemas/v1/examples/ncm.json`.
///
/// Optional fields are left out of the JSON when null. Fields that are
/// "nullable but required" in the contract (`decl`, `else`) are written as
/// `null`.
library;

typedef Json = Map<String, Object?>;

/// Where a node is: a path relative to the app root, or a `package:` URI.
final class Span {
  const Span(this.file, this.line);
  final String file;
  final int line;

  Json toJson() => {'file': file, 'line': line};
}

/// A node of the normalized tree, or a value inside it.
sealed class Ncm {
  const Ncm();
  Json toJson();
}

/// A resolved call: constructor, function, method or getter.
final class Invoke extends Ncm {
  const Invoke({
    required this.symbol,
    required this.decl,
    required this.args,
    required this.span,
    this.receiver,
    this.modifiers,
    this.type,
    this.typeArgs,
  });

  /// `<package>#<Name>` or `<package>#<Container>.<member>`.
  final String symbol;

  /// Opaque declaration handle, or null when there is none to navigate to.
  final String? decl;
  final Ncm? receiver;

  /// Named arguments by name, positional ones by index (`'0'`, `'1'`).
  final Map<String, Ncm> args;
  final List<Invoke>? modifiers;

  /// Static type of the call's result, for method and function calls
  /// (`context.read<LoginBloc>()` → `my_app#LoginBloc`).
  final String? type;

  /// Type arguments, written or inferred (`on<LoginSubmitted>(…)`); null
  /// where a type has no symbol (`void`, function types).
  final List<String?>? typeArgs;
  final Span span;

  @override
  Json toJson() => {
    't': 'invoke',
    'symbol': symbol,
    'decl': decl,
    if (receiver case final r?) 'receiver': r.toJson(),
    'args': {
      for (final MapEntry(:key, :value) in args.entries) key: value.toJson(),
    },
    if (modifiers case final m?) 'modifiers': [for (final i in m) i.toJson()],
    'type': ?type,
    'type_args': ?typeArgs,
    'span': span.toJson(),
  };
}

final class Conditional extends Ncm {
  const Conditional(
    this.cond,
    this.source,
    this.then,
    this.otherwise,
    this.span,
  );
  final Cond cond;
  final String source;
  final Ncm then;
  final Ncm? otherwise;
  final Span span;

  @override
  Json toJson() => {
    't': 'conditional',
    'cond': cond.toJson(),
    'source': source,
    'then': then.toJson(),
    'else': otherwise?.toJson(),
    'span': span.toJson(),
  };
}

final class Repeat extends Ncm {
  const Repeat(this.source, this.item, this.span, {this.each});
  final Ncm source;
  final Ncm item;
  final Span span;

  /// The loop variable's name (`for (final item in items)`, `.map((t) => …)`):
  /// [item] marks where it is read with [Expr.each].
  final String? each;

  @override
  Json toJson() => {
    't': 'repeat',
    'source': source.toJson(),
    'item': item.toJson(),
    'span': span.toJson(),
    'each': ?each,
  };
}

final class Ref extends Ncm {
  const Ref(this.symbol, this.decl, this.span);
  final String symbol;
  final String? decl;
  final Span span;

  @override
  Json toJson() => {
    't': 'ref',
    'symbol': symbol,
    'decl': decl,
    'span': span.toJson(),
  };
}

final class Opaque extends Ncm {
  const Opaque(this.source, this.span);
  final String source;
  final Span span;

  @override
  Json toJson() => {'t': 'opaque', 'source': source, 'span': span.toJson()};
}

final class Literal extends Ncm {
  /// A string, number, bool or null. [span] is where a string is written
  /// (text facts point at it); other literals have none.
  const Literal(this.value, [this.span]);
  final Object? value;
  final Span? span;

  @override
  Json toJson() => {
    't': 'literal',
    'value': value,
    if (span != null) 'span': span!.toJson(),
  };
}

final class Template extends Ncm {
  const Template(this.parts, [this.span]);
  final List<Ncm> parts;
  final Span? span;

  @override
  Json toJson() => {
    't': 'template',
    'parts': [for (final p in parts) p.toJson()],
    if (span != null) 'span': span!.toJson(),
  };
}

final class Const extends Ncm {
  /// [span] is where the constant is declared, when that is known.
  const Const(this.symbol, this.value, [this.span]);
  final String symbol;
  final Ncm value;
  final Span? span;

  @override
  Json toJson() => {
    't': 'const',
    'symbol': symbol,
    'value': value.toJson(),
    if (span != null) 'span': span!.toJson(),
  };
}

final class Closure extends Ncm {
  const Closure({
    required this.handle,
    required this.params,
    required this.returns,
    this.symbol,
    this.decl,
  });
  final String handle;
  final String? symbol;
  final String? decl;
  final List<String> params;
  final List<Ncm> returns;

  @override
  Json toJson() => {
    't': 'closure',
    'handle': handle,
    'symbol': ?symbol,
    'decl': ?decl,
    'params': params,
    'returns': [for (final r in returns) r.toJson()],
  };
}

final class Expr extends Ncm {
  const Expr(
    this.source, {
    this.symbol,
    this.decl,
    this.type,
    this.param,
    this.each,
    this.key,
    this.notifier,
    this.receiver,
  });
  final String source;
  final String? symbol;
  final String? decl;
  final String? type;

  /// The name of the parameter this reads, when it is a parameter of the
  /// named function, method or constructor whose code this is (not of a
  /// closure): the engine puts a call's argument in its place.
  final String? param;

  /// The loop variable this reads, itself (`source` is its name) or one of
  /// its fields (`item.label`, with the field's [symbol]).
  final String? each;

  /// A constant key looked up on the loop variable [each] (`item['title']`,
  /// `item[0]`): the engine reads that entry of each item.
  final Object? key;

  /// For a `.value` read (`open.value`): the app's field that holds the
  /// notifier, so a write to it (`open.value = true`) can be matched.
  final String? notifier;

  /// For a read of a getter the app declares on its own enum (`tab.label`,
  /// `Topic.billing.heading`): the value it is read on, so the engine can
  /// pick the getter's case for it.
  final Ncm? receiver;

  @override
  Json toJson() => {
    't': 'expr',
    'source': source,
    'symbol': ?symbol,
    'decl': ?decl,
    'type': ?type,
    'param': ?param,
    'each': ?each,
    'key': ?key,
    'notifier': ?notifier,
    'receiver': ?receiver?.toJson(),
  };
}

final class NcmList extends Ncm {
  const NcmList(this.items);
  final List<Ncm> items;

  @override
  Json toJson() => {
    't': 'list',
    'items': [for (final i in items) i.toJson()],
  };
}

final class NcmMap extends Ncm {
  const NcmMap(this.entries);

  /// Each entry with where it is written (resource readers need the line of
  /// a translation key).
  final List<(Ncm, Ncm, Span)> entries;

  @override
  Json toJson() => {
    't': 'map',
    'entries': [
      for (final (k, v, span) in entries)
        {'key': k.toJson(), 'value': v.toJson(), 'span': span.toJson()},
    ],
  };
}

/// A structured condition.
sealed class Cond {
  const Cond();
  Json toJson();
}

final class Not extends Cond {
  const Not(this.arg);
  final Cond arg;

  @override
  Json toJson() => {'op': 'not', 'arg': arg.toJson()};
}

/// `and` / `or` over two or more conditions.
final class Junction extends Cond {
  const Junction(this.op, this.args) : assert(op == 'and' || op == 'or');
  final String op;
  final List<Cond> args;

  @override
  Json toJson() => {
    'op': op,
    'args': [for (final a in args) a.toJson()],
  };
}

/// A comparison: `eq`, `ne`, `lt`, `le`, `gt`, `ge`.
final class Compare extends Cond {
  const Compare(this.op, this.left, this.right);
  final String op;
  final Ncm left;
  final Ncm right;

  @override
  Json toJson() => {'op': op, 'left': left.toJson(), 'right': right.toJson()};
}

/// A type test: `is` / `is_not`.
final class TypeTest extends Cond {
  const TypeTest(this.value, this.type, {this.negated = false});
  final Ncm value;
  final String type;
  final bool negated;

  @override
  Json toJson() => {
    'op': negated ? 'is_not' : 'is',
    'value': value.toJson(),
    'type': type,
  };
}

/// A condition with where its test is written. `calls` gives each condition
/// around a call its line, so an effect's `when` points at its test.
final class Located extends Cond {
  const Located(this.cond, this.span);
  final Cond cond;
  final Span span;

  @override
  Json toJson() => {...cond.toJson(), 'span': span.toJson()};
}

/// A value used as a boolean (`kIsWeb`, `user.isPremium`).
final class Truthy extends Cond {
  const Truthy(this.value);
  final Ncm value;

  @override
  Json toJson() => {'op': 'test', 'value': value.toJson()};
}
