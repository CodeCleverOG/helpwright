/// Dart AST → Normalized Code Model.
///
/// One rule: never drop anything silently. Every argument is kept; what can't
/// be normalized becomes `opaque` with its source. The normalizer knows Dart,
/// not frameworks: it never decides that a call is a button or an l10n key.
/// The one Flutter convention it knows is where a widget's UI is (`build`,
/// and `createState` for stateful widgets).
library;

import 'package:analyzer/dart/analysis/results.dart';
import 'package:analyzer/dart/ast/ast.dart' hide Literal;
import 'package:analyzer/dart/ast/token.dart';
import 'package:analyzer/dart/ast/visitor.dart';
import 'package:analyzer/dart/constant/value.dart';
import 'package:analyzer/dart/element/element.dart';
import 'package:analyzer/dart/element/type.dart';

import 'ncm.dart';
import 'session.dart';
import 'symbols.dart';

/// How deep private helpers are inlined into each other.
const maxInlineDepth = 8;

/// The symbol of a call of a function value with no declaration of its own
/// (`item['onTap'](context)`): the value is the call's receiver, as in Dart,
/// where `f(x)` is `f.call(x)`.
const functionCall = 'dart:core#Function.call';

/// What names mean while normalizing: parameters bound to arguments (when a
/// helper is inlined) and local variables (their initializers).
final class Env {
  const Env._(
    this._params,
    this._locals,
    this._inlining, [
    this.inline = true,
    this._each = const {},
    this._indexes = const {},
  ]);
  static const empty = Env._({}, {}, []);

  /// For `calls`: helpers are calls to report, not code to inline.
  static const calls = Env._({}, {}, [], false);

  final Map<Element, Ncm> _params;
  final Map<Element, (Expression, Env)> _locals;

  /// Loop variables in scope (`for (final item in items)`): read as
  /// [Expr.each], for the engine to put each item in place.
  final Map<Element, String> _each;

  /// Index variables of loops over a list (`for (var i = 0; i < xs.length;
  /// i++)`): `xs[i]` is read as [Expr.each], named by that text.
  final Map<Element, String> _indexes;

  /// Helpers being inlined, outermost first (recursion and depth guard).
  final List<Element> _inlining;
  final bool inline;

  bool get hasBindings => _params.isNotEmpty;

  /// The same names, for walking calls (no inlining).
  Env forCalls() => Env._(_params, _locals, _inlining, false, _each, _indexes);

  Env withLocal(Element local, Expression init) => Env._(
    _params,
    {..._locals, local: (init, this)},
    _inlining,
    inline,
    _each,
    _indexes,
  );

  Env withEach(Element variable, String name) => Env._(
    _params,
    _locals,
    _inlining,
    inline,
    {..._each, variable: name},
    _indexes,
  );

  Env withIndex(Element index, String name) => Env._(
    _params,
    _locals,
    _inlining,
    inline,
    _each,
    {..._indexes, index: name},
  );

  /// The names inside [helper] while it is inlined: its parameters, plus,
  /// for a function declared inside a body (`Widget panel() {…}`), the
  /// names around it that it reads (`rangeChoices`, a loop variable).
  Env inlining(Element helper, Map<Element, Ncm> params) =>
      helper is LocalFunctionElement
      ? Env._(
          {..._params, ...params},
          _locals,
          [..._inlining, helper],
          inline,
          _each,
          _indexes,
        )
      : Env._(params, const {}, [..._inlining, helper], inline);

  bool canInline(Element helper) =>
      inline &&
      _inlining.length < maxInlineDepth &&
      !_inlining.contains(helper);

  /// A stable text for the parameter bindings, used to tell closures apart.
  String bindingKey() {
    final entries = [
      for (final MapEntry(:key, :value) in _params.entries)
        '${key.name}=${value.toJson()}',
    ]..sort();
    return entries.join(',');
  }
}

/// A closure seen by the normalizer, so `calls` can see its surroundings.
typedef SeenClosure = ({FunctionExpression node, Env env, Normalizer by});

/// Normalizes code of one library. Helpers are only inlined from this
/// library, whose units are all resolved, so normalization is synchronous.
final class Normalizer {
  Normalizer(this.session, this.library, this.closures);

  final AnalysisSessionState session;
  final ResolvedLibraryResult library;

  /// Session-wide: closure handle → where it was seen.
  final Map<String, SeenClosure> closures;
  final _closureKeys = <String, String>{};
  final _reassigned = <Element, bool>{};

  String get _pkg => session.rootPackage;
  SymbolNames get _names => session.names;

  // ── spans ───────────────────────────────────────────────────────────────

  Span spanOf(AstNode node, [int? offset]) {
    final root = node.root;
    if (root is CompilationUnit) {
      final fragment = root.declaredFragment;
      if (fragment != null) {
        final source = fragment.source;
        return Span(
          session.filePathOf(source.fullName, source.uri),
          root.lineInfo.getLocation(offset ?? node.offset).lineNumber,
        );
      }
    }
    // Detached AST (a constant initializer from a summary): no position.
    return Span('dart:core', 1);
  }

  // ── declarations of this library ────────────────────────────────────────

  AstNode? _localDeclaration(Element element) {
    final fragment = element.nonSynthetic.firstFragment;
    final path = fragment.libraryFragment?.source.fullName;
    if (element.library != library.element || path == null) return null;
    for (final unit in library.units) {
      if (unit.path == path) return findDeclaration(unit.unit, fragment.offset);
    }
    return null;
  }

  FunctionBody? _bodyOf(AstNode? declaration) => switch (declaration) {
    MethodDeclaration(:final body) => body,
    FunctionDeclaration(:final functionExpression) => functionExpression.body,
    _ => null,
  };

  /// The UI a declaration builds: a widget's `build` (through `createState`
  /// for stateful widgets), or a function's or getter's result.
  Ncm? uiOf(Element element) {
    if (element is InterfaceElement) {
      final build = _ownMethod(element, 'build');
      if (build != null) return _resultOf(build, Env.empty);
      final createState = _ownMethod(element, 'createState');
      final state = createState == null ? null : _createdClass(createState);
      final stateBuild = state == null ? null : _ownMethod(state, 'build');
      if (stateBuild != null) return _resultOf(stateBuild, Env.empty);
      return _superCreation(element);
    }
    if (element is ExecutableElement && element is! ConstructorElement) {
      return _resultOf(element, Env.empty);
    }
    return null;
  }

  /// A subclass that only passes arguments to its superclass
  /// (`PillButton(...) : super(child: Text(label))`) builds what its
  /// superclass builds with those arguments: the super constructor call,
  /// with each `super.x` parameter passed on as `x`.
  Ncm? _superCreation(InterfaceElement type) {
    final ctor = type.constructors.where((c) => c.name == 'new').firstOrNull;
    final node = ctor == null ? null : _localDeclaration(ctor);
    final owner = _localDeclaration(type);
    // Only a class that declares nothing else but its fields: constructors
    // without bodies (a field its constructor sets, `this.useFade`, doesn't
    // change what the superclass builds; a method might).
    if (node is! ConstructorDeclaration ||
        node.body is! EmptyFunctionBody ||
        owner is! ClassDeclaration ||
        owner.body.members.any(
          (m) => m is! ConstructorDeclaration && m is! FieldDeclaration,
        )) {
      return null;
    }
    final call = node.initializers.whereType<SuperConstructorInvocation>();
    final superCtor = call.isEmpty
        ? ctor?.superConstructor?.baseElement
        : call.first.element?.baseElement;
    final symbol = symbolOf(superCtor, _names);
    // A plain data class (`Object` above it) builds nothing.
    if (superCtor == null || symbol == null || symbol == 'dart:core#Object') {
      return null;
    }
    final passed = <String, Ncm>{
      for (final p in node.parameters.parameters)
        if (p.declaredFragment?.element
            case final SuperFormalParameterElement e)
          (e.isPositional
              ? '${superCtor.formalParameters.indexOf(e.superConstructorParameter!)}'
              : e.name ?? '_'): Expr(
            e.name ?? '_',
            param: e.name,
          ),
    };
    return Invoke(
      symbol: symbol,
      decl: handleOf(superCtor.enclosingElement),
      args: {
        ...passed,
        if (call.isNotEmpty) ...args(call.first.argumentList, Env.empty),
      },
      span: spanOf(node),
    );
  }

  ExecutableElement? _ownMethod(InterfaceElement type, String name) {
    for (final m in type.methods) {
      if (m.name == name && !m.isAbstract) return m;
    }
    return null;
  }

  /// The class `createState` returns (`=> _LoginState()`), from this library.
  InterfaceElement? _createdClass(ExecutableElement createState) {
    final result = _resultOf(createState, Env.empty);
    if (result is! Invoke) return null;
    final name = result.decl == null ? null : parseName(result.decl!);
    if (name == null || name.member != null) return null;
    final e = topLevel(library.element, name.container);
    return e is InterfaceElement ? e : null;
  }

  /// The normalized result of [element]'s body in [env], or null when it has
  /// no body here or returns nothing.
  Ncm? _resultOf(ExecutableElement element, Env env) {
    final body = _bodyOf(_localDeclaration(element));
    return body == null ? null : result(body, env);
  }

  // ── function bodies ─────────────────────────────────────────────────────

  /// What a body returns, with `if`/`switch`/early returns as conditionals.
  /// Null when it returns no value.
  Ncm? result(FunctionBody body, Env env) => switch (body) {
    ExpressionFunctionBody(:final expression) => value(expression, env),
    BlockFunctionBody(:final block) => _sequence(
      block.statements,
      0,
      env,
      () => null,
    ),
    _ => null,
  };

  Ncm? _sequence(
    List<Statement> statements,
    int i,
    Env env,
    Ncm? Function() after,
  ) {
    if (i == statements.length) return after();
    final statement = statements[i];
    Ncm? next([Env? e]) => _sequence(statements, i + 1, e ?? env, after);

    switch (statement) {
      case ReturnStatement(:final expression):
        // `return;` returns no value; `return null;` returns the value null.
        return expression == null ? null : value(expression, env);
      case VariableDeclarationStatement(:final variables):
        var e = env;
        for (final v in variables.variables) {
          final local = v.declaredFragment?.element;
          if (local != null && v.initializer != null) {
            e = e.withLocal(local, v.initializer!);
          }
        }
        return next(e);
      case Block(statements: final inner):
        return _sequence(inner, 0, env, next);
      case _ when !_returnsValue(statement):
        return next();
      case IfStatement(
        :final expression,
        :final caseClause,
        :final thenStatement,
        :final elseStatement,
      ):
        final then = _sequence([thenStatement], 0, env, next);
        final otherwise = elseStatement == null
            ? next()
            : _sequence([elseStatement], 0, env, next);
        final c = caseClause == null
            ? cond(expression, env)
            : patternCond(
                value(expression, env),
                caseClause.guardedPattern,
                env,
              );
        final source = caseClause == null
            ? expression.toSource()
            : '${expression.toSource()} ${caseClause.toSource()}';
        return _conditional(c, source, then, otherwise, statement);
      case SwitchStatement(:final expression, :final members):
        return _switchStatement(expression, members, env, next, statement);
      case TryStatement(:final body):
        return _sequence([body], 0, env, next);
      default:
        // A loop or another statement that returns from inside: not followed.
        return Opaque(statement.toSource(), spanOf(statement));
    }
  }

  Ncm? _conditional(
    Cond c,
    String source,
    Ncm? then,
    Ncm? otherwise,
    AstNode at,
  ) {
    if (then == null && otherwise == null) return null;
    if (then == null) {
      return Conditional(negate(c), source, otherwise!, null, spanOf(at));
    }
    return Conditional(c, source, then, otherwise, spanOf(at));
  }

  Ncm? _switchStatement(
    Expression subject,
    List<SwitchMember> members,
    Env env,
    Ncm? Function() after,
    AstNode at,
  ) {
    final v = value(subject, env);
    final cases = <(Cond?, String, Ncm?, AstNode)>[];
    for (var m = 0; m < members.length; m++) {
      final member = members[m];
      // Empty cases fall through to the next statements (`case a: case b:`).
      var body = m;
      while (body < members.length - 1 && members[body].statements.isEmpty) {
        body++;
      }
      final run = _sequence(members[body].statements, 0, env, after);
      switch (member) {
        case SwitchDefault():
          cases.add((null, 'default', run, member));
        case SwitchCase(:final expression):
          cases.add((
            Compare('eq', v, value(expression, env)),
            '${subject.toSource()} == ${expression.toSource()}',
            run,
            member,
          ));
        case SwitchPatternCase(:final guardedPattern):
          cases.add((
            patternCond(v, guardedPattern, env),
            '${subject.toSource()} case ${guardedPattern.toSource()}',
            run,
            member,
          ));
      }
    }
    return _chain(cases, after);
  }

  /// `if c1 then r1 else if c2 then r2 … else rest`; a null cond is `default`.
  Ncm? _chain(
    List<(Cond?, String, Ncm?, AstNode)> cases,
    Ncm? Function() rest,
  ) {
    Ncm? otherwise = rest();
    for (final (c, source, run, at) in cases.reversed) {
      otherwise = c == null ? run : _conditional(c, source, run, otherwise, at);
    }
    return otherwise;
  }

  static bool _returnsValue(Statement s) {
    final finder = _ReturnFinder();
    s.accept(finder);
    return finder.found;
  }

  // ── values ──────────────────────────────────────────────────────────────

  Ncm value(Expression e, Env env) {
    switch (e) {
      case ParenthesizedExpression(:final expression):
        return value(expression, env);
      case AsExpression(:final expression):
        return value(expression, env);
      // A future's value is what the awaited call gives (`home: await _firstPage()`).
      case AwaitExpression(:final expression):
        return value(expression, env);
      case PostfixExpression(:final operand, :final operator)
          when operator.type == TokenType.BANG:
        return value(operand, env);
      case NullLiteral():
        return const Literal(null);
      case BooleanLiteral(:final value):
        return Literal(value);
      case IntegerLiteral(value: final v?):
        return Literal(v);
      case DoubleLiteral(:final value):
        return Literal(value);
      case PrefixExpression(
            :final operator,
            operand: IntegerLiteral(value: final num v?) ||
                DoubleLiteral(value: final num v),
          )
          when operator.type == TokenType.MINUS:
        return Literal(-v);
      case SimpleStringLiteral(:final value):
        return Literal(value, spanOf(e));
      case AdjacentStrings(:final strings):
        return _joinStrings([
          for (final s in strings) value(s, env),
        ], spanOf(e));
      case StringInterpolation(:final elements):
        return _joinStrings([
          for (final part in elements)
            switch (part) {
              InterpolationString(:final value) => Literal(value),
              InterpolationExpression(:final expression) => _interpolated(
                expression,
                env,
              ),
            },
        ], spanOf(e));
      case ListLiteral(:final elements):
        return NcmList(_elements(elements, env));
      case SetOrMapLiteral(:final elements, isMap: false):
        return NcmList(_elements(elements, env));
      case SetOrMapLiteral(:final elements):
        return NcmMap([
          for (final el in elements)
            if (el is MapLiteralEntry)
              (value(el.key, env), value(el.value, env), spanOf(el))
            else
              (
                Opaque(el.toSource(), spanOf(el)),
                const Literal(null),
                spanOf(el),
              ),
        ]);
      case ConditionalExpression(
        :final condition,
        :final thenExpression,
        :final elseExpression,
      ):
        return Conditional(
          cond(condition, env),
          condition.toSource(),
          value(thenExpression, env),
          value(elseExpression, env),
          spanOf(e),
        );
      case SwitchExpression(:final expression, :final cases):
        final v = value(expression, env);
        return _chain([
              for (final c in cases)
                if (c.guardedPattern.pattern is WildcardPattern &&
                    c.guardedPattern.whenClause == null)
                  (null, 'default', value(c.expression, env), c)
                else
                  (
                    patternCond(v, c.guardedPattern, env),
                    '${expression.toSource()} case ${c.guardedPattern.toSource()}',
                    value(c.expression, env),
                    c,
                  ),
            ], () => null) ??
            Opaque(e.toSource(), spanOf(e));
      case FunctionExpression():
        return closure(e, env);
      case InstanceCreationExpression():
        return _creation(e, env);
      case MethodInvocation():
        return _invocation(e, env);
      case PropertyAccess(:final realTarget, :final propertyName)
          when propertyName.name == 'value' && realTarget is MethodInvocation:
        // `pages.entries.firstWhere((e) => e.key == page).value`: the page
        // for each value the field can hold.
        final found = _firstWhere(realTarget, env);
        if (found != null) return found;
        return _reference(e, env);
      case SimpleIdentifier() || PrefixedIdentifier() || PropertyAccess():
        return _reference(e, env);
      case FunctionReference(:final function):
        return value(function, env);
      case FunctionExpressionInvocation():
        return _callableInvocation(e, env);
      case CascadeExpression(:final target, :final cascadeSections):
        return _cascade(e, target, cascadeSections, env);
      case ThrowExpression() || RethrowExpression():
        return Opaque(e.toSource(), spanOf(e));
      // A constant map looked up with a constant key: the entry's value, where
      // it is written (`_strings['login']` → 'Login').
      // A list of widgets indexed by a runtime value (`_pages[_index]`) is
      // one of its items: all of them, for the engine to walk. Data lists
      // (`_ids[index]`) stay runtime values.
      case IndexExpression(index: SimpleIdentifier i)
          when env._indexes[i.element] == e.toSource():
        return Expr(
          e.toSource(),
          type: typeSymbol(e.staticType, _names),
          each: e.toSource(),
        );
      case IndexExpression(:final realTarget, :final index):
        final target = value(realTarget, env);
        final key = value(index, env);
        // An entry of the loop's item by a constant key (`item['title']`):
        // each item's entry, for the engine. Not a key the loop
        // writes (`item['count'] = 0`): its value changes.
        if (_eachEntry(e, target, key) case final read?) return read;
        // A constant map (or a list, when the index's values are known) looked
        // up by a field: one branch per value, for the engine.
        return _lookup(target, key) ??
            _byConstKey(target, key, index) ??
            _item(target, key) ??
            _expr(e);
      // `a ?? b` with a constant `a` (not null) is `a`; anything else is a
      // runtime value.
      case BinaryExpression(:final operator, :final leftOperand)
          when operator.type == TokenType.QUESTION_QUESTION:
        final left = value(leftOperand, env);
        final folded = left is Const ? left.value : left;
        return folded is Literal && folded.value != null ? left : _expr(e);
      default:
        return _expr(e);
    }
  }

  /// `var i = 0; i < xs.length; i++` (or `++i`, `i += 1`): the index
  /// variable and `xs`. Null for any other counting loop.
  static (Element, Expression)? _indexLoop(ForLoopParts parts) {
    if (parts is! ForPartsWithDeclarations) return null;
    final vars = parts.variables.variables;
    final v = vars.length == 1 ? vars.first : null;
    final index = v?.declaredFragment?.element;
    if (index == null || v!.initializer?.toSource() != '0') return null;
    final cond = parts.condition;
    if (cond is! BinaryExpression ||
        cond.operator.type != TokenType.LT ||
        cond.leftOperand is! SimpleIdentifier ||
        (cond.leftOperand as SimpleIdentifier).element != index) {
      return null;
    }
    final list = switch (cond.rightOperand) {
      PrefixedIdentifier(:final prefix, :final identifier)
          when identifier.name == 'length' =>
        prefix,
      PropertyAccess(:final realTarget, :final propertyName)
          when propertyName.name == 'length' =>
        realTarget,
      _ => null,
    };
    final name = v.name.lexeme;
    final step = parts.updaters.map((u) => u.toSource()).join(',');
    if (list == null || !{'$name++', '++$name', '$name += 1'}.contains(step)) {
      return null;
    }
    return (index, list);
  }

  /// `item['title']` on the loop variable `item` with a constant key, as a
  /// read of that entry; null otherwise, or when the code writes that entry
  /// of the variable (`item['count'] = 0`).
  Expr? _eachEntry(IndexExpression e, Ncm target, Ncm key) {
    if (target is! Expr || target.each == null) return null;
    if (target.source != target.each || target.key != null) return null;
    final k = key is Const ? key.value : key;
    if (k is! Literal || (k.value is! String && k.value is! int)) return null;
    final variable = switch (e.realTarget) {
      SimpleIdentifier(:final element) => element?.baseElement,
      _ => null,
    };
    if (variable == null || _entryWritten(e, variable, k.value!)) return null;
    return Expr(
      e.toSource(),
      type: typeSymbol(e.staticType, _names),
      each: target.each,
      key: k.value,
    );
  }

  /// Whether code where [variable] is in scope writes its entry [key].
  static bool _entryWritten(AstNode at, Element variable, Object key) {
    final declared = variable.firstFragment.nameOffset;
    AstNode scope = at;
    while (scope.parent != null &&
        (declared == null ||
            scope.offset > declared ||
            scope.end <= declared)) {
      scope = scope.parent!;
    }
    final finder = _EntryWrites(variable, key);
    scope.accept(finder);
    return finder.found;
  }

  static Ncm? _item(Ncm target, Ncm key) {
    final list = target is Const ? target.value : target;
    // `flag ? [A(), B()] : [C(), D()]`: the item on each side.
    if (list is Conditional) {
      final then = _item(list.then, key);
      final otherwise = list.otherwise == null
          ? null
          : _item(list.otherwise!, key);
      if (then == null || (list.otherwise != null && otherwise == null)) {
        return null;
      }
      return Conditional(list.cond, list.source, then, otherwise, list.span);
    }
    if (list is! NcmList) return null;
    final k = key is Const ? key.value : key;
    if (k is Literal) {
      final i = k.value;
      return i is int && i >= 0 && i < list.items.length ? list.items[i] : null;
    }
    return list.items.isNotEmpty && list.items.every(_isWidgetCall)
        ? list
        : null;
  }

  /// A widget built here: a call, a constant one, or one of two by a test.
  static bool _isWidgetCall(Ncm n) => switch (n) {
    Invoke() => true,
    Const(:final value) => _isWidgetCall(value),
    Conditional(:final then, :final otherwise) =>
      _isWidgetCall(then) && (otherwise == null || _isWidgetCall(otherwise)),
    _ => false,
  };

  /// `map[field]` when [map] is a constant map of widgets, or `list[field]`
  /// when every value [field] can hold is a known index. One branch per
  /// value (`field == key ? page`). A list whose index isn't a closed set of
  /// constants is left to [_item] (every widget, as before).
  Ncm? _byConstKey(Ncm target, Ncm key, Expression keyExpr) {
    final node = target is Const ? target.value : target;
    if (node is NcmMap) return _mapChain(node, key, keyExpr);
    if (node is NcmList) return _listChain(node, key, keyExpr);
    return null;
  }

  Ncm? _mapChain(NcmMap map, Ncm key, Expression keyExpr) {
    if (map.entries.isEmpty || !map.entries.every((e) => _isWidgetCall(e.$2))) {
      return null;
    }
    final keyed = [
      for (final (k, v, span) in map.entries)
        if (_identity(k) != null) (k, v, span),
    ];
    if (keyed.isEmpty) return null;
    return _valueChain(_matching(keyed, keyExpr), key, keyExpr);
  }

  /// Null when the index isn't a closed set of constants: the caller keeps
  /// every widget in the list.
  Ncm? _listChain(NcmList list, Ncm key, Expression keyExpr) {
    if (list.items.isEmpty || !list.items.every(_isWidgetCall)) return null;
    final domain = _domainFor(keyExpr);
    if (domain == null) return null;
    final entries = <(Ncm, Ncm, Span)>[];
    final seen = <int>{};
    for (final value in domain) {
      final n = value is Const ? value.value : value;
      if (n is! Literal || n.value is! int) return null;
      final i = n.value as int;
      if (i < 0 || i >= list.items.length || !seen.add(i)) continue;
      final item = list.items[i];
      entries.add((Literal(i), item, _nodeSpan(item, spanOf(keyExpr))));
    }
    if (entries.isEmpty) return null;
    return _valueChain(entries, key, keyExpr);
  }

  /// The entries whose key is a value [keyExpr] can hold, or all of them when
  /// that set isn't known or matches nothing (a missed value must not hide
  /// every page).
  List<(Ncm, Ncm, Span)> _matching(
    List<(Ncm, Ncm, Span)> entries,
    Expression keyExpr,
  ) {
    final domain = _domainFor(keyExpr);
    if (domain == null) return entries;
    final matched = [
      for (final e in entries)
        if (domain.any((d) => _same(d, e.$1))) e,
    ];
    return matched.isEmpty ? entries : matched;
  }

  Ncm _valueChain(List<(Ncm, Ncm, Span)> chosen, Ncm key, Expression keyExpr) {
    final text = keyExpr.toSource();
    Ncm? elseNode;
    // The constant is on the left, so this isn't read as a view-picker switch
    // (that one tests the field on the left). The source still reads
    // `field == value`.
    for (final (k, v, span) in chosen.reversed) {
      elseNode = Conditional(
        Compare('eq', k, key),
        '$text == ${_keyText(k)}',
        v,
        elseNode,
        span,
      );
    }
    return elseNode!;
  }

  /// `pages.entries.firstWhere((e) => e.key == page).value`, including a
  /// predicate that returns true inside `if (e.key == page)`.
  Ncm? _firstWhere(MethodInvocation e, Env env) {
    if (e.methodName.name != 'firstWhere') return null;
    final mapExpr = _entriesOf(e.realTarget);
    if (mapExpr == null) return null;
    final fn = _predicate(e.argumentList);
    if (fn == null) return null;
    final compared = _predicateKey(fn);
    if (compared == null) return null;
    final map = value(mapExpr, env);
    final node = map is Const ? map.value : map;
    if (node is! NcmMap) return null;
    return _mapChain(node, value(compared, env), compared);
  }

  static Expression? _entriesOf(Expression? target) {
    if (target is PrefixedIdentifier && target.identifier.name == 'entries') {
      return target.prefix;
    }
    if (target is PropertyAccess && target.propertyName.name == 'entries') {
      return target.realTarget;
    }
    return null;
  }

  static FunctionExpression? _predicate(ArgumentList list) {
    for (final a in list.arguments) {
      if (a is NamedArgument && a.name.lexeme != 'test') continue;
      final expr = a is NamedArgument ? a.argumentExpression : a;
      if (expr is FunctionExpression) return expr;
    }
    return null;
  }

  /// The expression a `firstWhere` predicate compares to `param.key`.
  static Expression? _predicateKey(FunctionExpression fn) {
    final params = fn.parameters?.parameters;
    if (params == null || params.length != 1) return null;
    final name = params.single.name?.lexeme;
    if (name == null) return null;
    final body = fn.body;
    if (body is ExpressionFunctionBody) return _eqKey(body.expression, name);
    if (body is! BlockFunctionBody) return null;
    for (final s in body.block.statements) {
      if (s is! IfStatement) continue;
      final key = _eqKey(s.expression, name);
      if (key != null && _returnsTrue(s.thenStatement)) return key;
    }
    return null;
  }

  static Expression? _eqKey(Expression e, String param) {
    if (e is! BinaryExpression || e.operator.type != TokenType.EQ_EQ) {
      return null;
    }
    if (_isParamKey(e.leftOperand, param)) return e.rightOperand;
    if (_isParamKey(e.rightOperand, param)) return e.leftOperand;
    return null;
  }

  static bool _isParamKey(Expression e, String param) {
    if (e is PrefixedIdentifier &&
        e.prefix.name == param &&
        e.identifier.name == 'key') {
      return true;
    }
    if (e is PropertyAccess && e.propertyName.name == 'key') {
      final target = e.realTarget;
      return target is SimpleIdentifier && target.name == param;
    }
    return false;
  }

  static bool _returnsTrue(Statement s) => switch (s) {
    ReturnStatement(:final expression) =>
      expression is BooleanLiteral && expression.value,
    Block(:final statements) => statements.any(_returnsTrue),
    _ => false,
  };

  /// The constants [keyExpr] can hold, when it reads an app field whose every
  /// write and initializer is a constant. Null when it isn't a field, or any
  /// write isn't a constant: the lookup keeps every entry.
  List<Ncm>? _domainFor(Expression keyExpr) {
    final field = _fieldRead(keyExpr);
    if (field == null) return null;
    final symbol = symbolOf(field, _names);
    if (symbol == null) return null;
    return _closedDomain(field, symbol);
  }

  List<Ncm>? _closedDomain(Element field, String symbol) {
    final key = field.baseElement;
    if (_domains.containsKey(key)) return _domains[key];
    if (!_domainBusy.add(key)) return null;
    List<Ncm>? found;
    try {
      found = _readDomain(key, symbol);
    } finally {
      _domainBusy.remove(key);
    }
    return _domains[key] = found;
  }

  List<Ncm>? _readDomain(Element field, String symbol) {
    final written = <Expression>[];
    var open = false;
    final declaration = _localDeclaration(field);
    if (declaration is VariableDeclaration && declaration.initializer != null) {
      written.add(declaration.initializer!);
    }
    final finder = _DomainWrites(
      field,
      symbol,
      (e) => fieldWrite(e, Env.empty),
      written,
      () => open = true,
    );
    for (final unit in library.units) {
      unit.unit.accept(finder);
    }
    if (open) return null;
    final consts = <Ncm>[];
    for (final e in written) {
      final v = value(e, Env.empty);
      if (_identity(v) == null) return null;
      consts.add(v);
    }
    return consts.isEmpty ? null : consts;
  }

  /// A field this expression reads: `_page`, or `_page.value` (the notifier
  /// the write records).
  static Element? _fieldRead(Expression e) {
    var expr = e;
    while (true) {
      switch (expr) {
        case ParenthesizedExpression(:final expression):
          expr = expression;
        case PostfixExpression(:final operand, :final operator)
            when operator.type == TokenType.BANG:
          expr = operand;
        case PrefixedIdentifier(:final identifier, :final prefix)
            when identifier.name == 'value':
          return _asField(prefix.element);
        case PropertyAccess(:final propertyName, :final realTarget)
            when propertyName.name == 'value' && realTarget is SimpleIdentifier:
          return _asField(realTarget.element);
        case SimpleIdentifier(:final element):
          return _asField(element);
        default:
          return null;
      }
    }
  }

  static Element? _asField(Element? e) {
    final el = e?.baseElement;
    final variable = el is PropertyAccessorElement
        ? el.variable.baseElement
        : el;
    if (variable is FieldElement || variable is TopLevelVariableElement) {
      return variable;
    }
    return null;
  }

  static String? _identity(Ncm n) {
    final lit = n is Literal
        ? n
        : n is Const && n.value is Literal
        ? n.value as Literal
        : null;
    if (lit != null) {
      final v = lit.value;
      if (v is String) return 's:$v';
      if (v is num) return 'n:$v';
      if (v is bool) return 'b:$v';
      if (v == null) return 'null';
    }
    if (n is Const && n.value is Invoke) return 'e:${n.symbol}';
    return null;
  }

  static bool _same(Ncm a, Ncm b) {
    final x = _identity(a);
    return x != null && x == _identity(b);
  }

  static String _keyText(Ncm key) {
    final n = key is Const ? key.value : key;
    if (n is Literal) {
      final v = n.value;
      return v is String ? "'$v'" : '$v';
    }
    if (key is Const) return key.symbol.split('#').last;
    return '?';
  }

  static Span _nodeSpan(Ncm n, Span fallback) => switch (n) {
    Invoke(:final span) => span,
    Conditional(:final span) => span,
    Const(:final span) when span != null => span,
    _ => fallback,
  };

  static Ncm? _lookup(Ncm target, Ncm key) {
    final map = target is Const ? target.value : target;
    final k = key is Const ? key.value : key;
    if (map is! NcmMap || k is! Literal || k.value == null) return null;
    for (final (entryKey, entryValue, _) in map.entries) {
      final ek = entryKey is Const ? entryKey.value : entryKey;
      if (ek is Literal && ek.value == k.value) return entryValue;
    }
    return null;
  }

  Expr _expr(Expression e, [Element? element, String? each]) {
    final el = element?.baseElement;
    return Expr(
      e.toSource(),
      symbol: symbolOf(el, _names),
      decl: handleOf(el),
      type: typeSymbol(e.staticType, _names),
      param:
          el is FormalParameterElement &&
              symbolOf(el.enclosingElement, _names) != null
          ? el.name
          : null,
      each: each,
    );
  }

  /// A part of a string template. A local that holds a runtime value keeps
  /// the name it is written with (`'Note $id'` → `{id}`, not its initializer).
  Ncm _interpolated(Expression e, Env env) {
    final v = value(e, env);
    if (e is SimpleIdentifier && v is Expr && v.source != e.name) {
      return Expr(e.name, type: v.type);
    }
    return v;
  }

  /// Joins string parts into one literal or a template written at [span].
  /// The parts themselves carry no span: the text is one fact.
  Ncm _joinStrings(List<Ncm> parts, [Span? span]) {
    final flat = <Ncm>[
      for (final p in parts)
        if (p is Template)
          ...p.parts
        else if (p case Literal(value: final String s))
          Literal(s)
        else
          p,
    ];
    final merged = <Ncm>[];
    for (final p in flat) {
      if (p case Literal(value: final String s)) {
        if (s.isEmpty) continue;
        final last = merged.isEmpty ? null : merged.last;
        if (last case Literal(value: final String prev)) {
          merged[merged.length - 1] = Literal('$prev$s');
          continue;
        }
      }
      merged.add(p);
    }
    if (merged.isEmpty) return Literal('', span);
    if (merged case [Literal(:final value)]) return Literal(value, span);
    return Template(merged, span);
  }

  List<Ncm> _elements(List<CollectionElement> elements, Env env) => [
    for (final el in elements) ..._element(el, env),
  ];

  List<Ncm> _element(CollectionElement el, Env env) {
    switch (el) {
      case Expression():
        return [value(el, env)];
      case SpreadElement(:final expression):
        final v = value(expression, env);
        return v is NcmList ? v.items : [v];
      // `?x` (Dart 3.8): the item is in the list when `x` is not null.
      case NullAwareElement(value: final item):
        final v = value(item, env);
        return [
          Conditional(
            Compare('ne', v, const Literal(null)),
            '${item.toSource()} != null',
            v,
            null,
            spanOf(el),
          ),
        ];
      case IfElement(
        :final expression,
        :final caseClause,
        :final thenElement,
        :final elseElement,
      ):
        final c = caseClause == null
            ? cond(expression, env)
            : patternCond(
                value(expression, env),
                caseClause.guardedPattern,
                env,
              );
        final source = caseClause == null
            ? expression.toSource()
            : '${expression.toSource()} ${caseClause.toSource()}';
        return [
          Conditional(
            c,
            source,
            _single(_element(thenElement, env)),
            elseElement == null ? null : _single(_element(elseElement, env)),
            spanOf(el),
          ),
        ];
      case ForElement(:final forLoopParts, :final body)
          when _indexLoop(forLoopParts) != null:
        // `for (var i = 0; i < xs.length; i++)`: a loop over `xs`, its items
        // read as `xs[i]`.
        final (index, list) = _indexLoop(forLoopParts)!;
        final name = '${list.toSource()}[${index.name}]';
        return [
          Repeat(
            value(list, env),
            _single(_element(body, env.withIndex(index, name))),
            spanOf(el),
            each: name,
          ),
        ];
      case ForElement(:final forLoopParts, :final body):
        final source = switch (forLoopParts) {
          ForEachParts(:final iterable) => value(iterable, env),
          // `for (var i = 0; i < n; i++)`: a repeat over a runtime count.
          _ => Expr(forLoopParts.toSource()),
        };
        final variable = forLoopParts is ForEachPartsWithDeclaration
            ? forLoopParts.loopVariable
            : null;
        final element = variable?.declaredFragment?.element;
        final inner = element == null
            ? env
            : env.withEach(element, variable!.name.lexeme);
        return [
          Repeat(
            source,
            _single(_element(body, inner)),
            spanOf(el),
            each: element == null ? null : variable!.name.lexeme,
          ),
        ];
      default:
        return [Opaque(el.toSource(), spanOf(el))];
    }
  }

  /// `Bloc()..add(Started())`: calls applied to a created object are its
  /// modifiers. Other cascades (`Paint()..color = c`) stay opaque.
  Ncm _cascade(
    CascadeExpression e,
    Expression target,
    List<Expression> sections,
    Env env,
  ) {
    final base = value(target, env);
    final calls = [
      for (final s in sections)
        if (s is MethodInvocation) value(s, env),
    ];
    if (base is! Invoke ||
        calls.length != sections.length ||
        calls.any((c) => c is! Invoke)) {
      return Opaque(e.toSource(), spanOf(target));
    }
    return Invoke(
      symbol: base.symbol,
      decl: base.decl,
      receiver: base.receiver,
      args: base.args,
      modifiers: [...?base.modifiers, ...calls.cast<Invoke>()],
      type: base.type,
      typeArgs: base.typeArgs,
      span: base.span,
    );
  }

  static Ncm _single(List<Ncm> items) =>
      items.length == 1 ? items.single : NcmList(items);

  // ── calls ───────────────────────────────────────────────────────────────

  Map<String, Ncm> args(ArgumentList list, Env env) {
    final out = <String, Ncm>{};
    var index = 0;
    for (final a in list.arguments) {
      if (a is NamedArgument) {
        out[a.name.lexeme] = value(a.argumentExpression, env);
      } else {
        out['${index++}'] = value(a as Expression, env);
      }
    }
    return out;
  }

  Ncm _creation(InstanceCreationExpression e, Env env) {
    final ctor = e.constructorName.element?.baseElement;
    final symbol = symbolOf(ctor, _names);
    if (ctor == null || symbol == null) return _expr(e);
    if (symbol == 'dart:core#List.generate') {
      final repeated = _repeat(e.argumentList, 0, 1, env, e);
      if (repeated != null) return repeated;
    }
    final type = e.staticType;
    return Invoke(
      symbol: symbol,
      decl: handleOf(ctor.enclosingElement),
      args: args(e.argumentList, env),
      typeArgs: _typeArgs(type is InterfaceType ? type.typeArguments : null),
      span: spanOf(e),
    );
  }

  /// Symbols of type arguments, or null when there are none with a symbol.
  List<String?>? _typeArgs(List<DartType>? types) {
    if (types == null || types.isEmpty) return null;
    final symbols = [for (final t in types) typeSymbol(t, _names)];
    return symbols.every((s) => s == null) ? null : symbols;
  }

  /// A call of a callable object (`emit(state)`, which runs `Emitter.call`),
  /// or of a function stored in a field (`_checkPassword()`, `widget.onTap()`).
  Ncm _callableInvocation(FunctionExpressionInvocation e, Env env) =>
      _functionCall(
        e.function,
        e.argumentList,
        e,
        env,
        e.element?.baseElement,
        e.typeArgumentTypes,
      );

  /// A call of a function value, however it is written: `onTap()`,
  /// `onTap!()`, `(onTap)()`, `onTap.call()`, `onTap?.call()`.
  Ncm _functionCall(
    Expression function,
    ArgumentList argumentList,
    Expression e,
    Env env,
    Element? callable,
    List<DartType>? typeArgs,
  ) {
    var fn = function;
    while (true) {
      if (fn is ParenthesizedExpression) {
        fn = fn.expression;
      } else if (fn is PostfixExpression &&
          fn.operator.type == TokenType.BANG) {
        fn = fn.operand;
      } else {
        break;
      }
    }
    Element? element = callable;
    Ncm? receiver = value(fn, env);
    if (element == null) {
      // The field itself is the callee; its object (if written) the receiver.
      final (field, target) = switch (fn) {
        SimpleIdentifier(:final element) => (element, null),
        PrefixedIdentifier(:final element, :final prefix) => (element, prefix),
        PropertyAccess(:final propertyName, :final realTarget) => (
          propertyName.element,
          realTarget,
        ),
        _ => (null, null),
      };
      element = field is PropertyAccessorElement ? field.variable : field;
      // A function the caller passed (`builder(context)` in a sheet helper):
      // what the bound function returns, else a read of the parameter, for
      // the engine to put the caller's function in place.
      if (element is FormalParameterElement) {
        if (receiver case Closure(:final returns) when returns.length == 1) {
          return returns.single;
        }
        return _expr(e, element);
      }
      receiver = _receiver(target, env);
    }
    final symbol = symbolOf(element, _names);
    // A function value with no declaration of its own (`item['onTap'](c)`,
    // a local holding a closure): a call of that value, so the engine follows
    // the function it is, or knows the trail ends here.
    if (symbol == null) {
      return Invoke(
        symbol: functionCall,
        decl: null,
        receiver: value(fn, env),
        args: args(argumentList, env),
        type: typeSymbol(e.staticType, _names),
        span: spanOf(e),
      );
    }
    return Invoke(
      symbol: symbol,
      decl: handleOf(element),
      receiver: receiver,
      args: args(argumentList, env),
      type: typeSymbol(e.staticType, _names),
      typeArgs: _typeArgs(typeArgs),
      span: spanOf(e),
    );
  }

  /// `List.generate(n, (i) => …)`, `items.map((x) => …)`: one template.
  Repeat? _repeat(
    ArgumentList list,
    int? sourceArg,
    int fnArg,
    Env env,
    AstNode at, [
    Ncm? source,
  ]) {
    final positional = [
      for (final a in list.arguments)
        if (a is Expression) a,
    ];
    if (positional.length <= fnArg) return null;
    // The function's one parameter is the loop variable (`(t) => Tile(t)`).
    final fnNode = positional[fnArg];
    final params = fnNode is FunctionExpression
        ? fnNode.parameters?.parameters
        : null;
    final param = params?.length == 1 ? params!.single : null;
    final element = param?.declaredFragment?.element;
    final name = param?.name?.lexeme;
    final fn = value(
      fnNode,
      element == null || name == null ? env : env.withEach(element, name),
    );
    if (fn is! Closure || fn.returns.length != 1) return null;
    final from = source ?? value(positional[sourceArg!], env);
    return Repeat(
      from,
      fn.returns.single,
      spanOf(at),
      each: element == null ? null : name,
    );
  }

  Ncm _invocation(MethodInvocation e, Env env) {
    final element = e.methodName.element?.baseElement;
    final target = e.realTarget;
    // `onTap.call()`, `onTap?.call()`: a call of the function value itself.
    final targetType = target?.staticType;
    if (target != null &&
        e.methodName.name == 'call' &&
        (targetType is FunctionType ||
            (targetType?.isDartCoreFunction ?? false))) {
      return _functionCall(
        target,
        e.argumentList,
        e,
        env,
        null,
        e.typeArgumentTypes,
      );
    }
    final symbol = symbolOf(element, _names);

    if (target != null && e.argumentList.arguments.length == 1) {
      if (symbol == 'dart:core#Iterable.map') {
        final repeated = _repeat(
          e.argumentList,
          null,
          0,
          env,
          e,
          value(target, env),
        );
        if (repeated != null) return repeated;
      }
    }
    if (target != null &&
        e.argumentList.arguments.isEmpty &&
        (symbol == 'dart:core#Iterable.toList' ||
            symbol == 'dart:core#Iterable.toSet')) {
      final inner = value(target, env);
      if (inner is Repeat) return inner;
    }

    if (element is ExecutableElement && _inlinable(element, target)) {
      final inlined = _inline(element, e.argumentList, env);
      if (inlined != null) return inlined;
    }
    if (env.inline &&
        element is ExecutableElement &&
        _isLocalHelper(element, target) &&
        !env.canInline(element)) {
      return Ref(
        symbol ?? '$_pkg#${e.methodName.name}',
        handleOf(element),
        spanOf(e),
      );
    }
    if (symbol == null) return _expr(e);
    return Invoke(
      symbol: symbol,
      decl: handleOf(
        element is ConstructorElement ? element.enclosingElement : element,
      ),
      receiver: _receiver(target, env),
      args: args(e.argumentList, env),
      type: typeSymbol(e.staticType, _names),
      typeArgs: _typeArgs(e.typeArgumentTypes),
      span: spanOf(e, e.methodName.offset),
    );
  }

  /// The receiver of a call, unless it is a type or an import prefix.
  Ncm? _receiver(Expression? target, Env env) {
    if (target == null) return null;
    if (target is Identifier) {
      final el = target.element;
      if (el is InterfaceElement ||
          el is PrefixElement ||
          el is ExtensionElement ||
          el is TypeAliasElement) {
        return null;
      }
    }
    return value(target, env);
  }

  /// A helper of this library: a member called on `this` (implicitly or
  /// not), or a private function or static member.
  bool _isLocalHelper(ExecutableElement element, Expression? target) {
    if (element.library != library.element) return false;
    if (element is ConstructorElement) return false;
    final onThis = target == null || target is ThisExpression;
    if (element.enclosingElement is LibraryElement) {
      return element.isPrivate;
    }
    return onThis || (element.isStatic && element.isPrivate);
  }

  bool _inlinable(ExecutableElement element, Expression? target) =>
      _isLocalHelper(element, target);

  /// [element]'s result with its parameters bound to [list], or null.
  Ncm? _inline(ExecutableElement element, ArgumentList? list, Env env) {
    if (!env.canInline(element)) return null;
    final body = _bodyOf(_localDeclaration(element));
    if (body == null) return null;
    final params = <Element, Ncm>{};
    if (list != null) {
      final positional = [
        for (final p in element.formalParameters)
          if (p.isPositional) p,
      ];
      var i = 0;
      for (final a in list.arguments) {
        if (a is NamedArgument) {
          final p = element.formalParameters.where(
            (p) => p.isNamed && p.name == a.name.lexeme,
          );
          if (p.isNotEmpty) params[p.first] = value(a.argumentExpression, env);
        } else if (i < positional.length) {
          params[positional[i++]] = value(a as Expression, env);
        }
      }
    }
    return result(body, env.inlining(element, params));
  }

  /// A write to a field of the app's own code, as a call of that field with
  /// the written value as `value`: `_missing = true`, `_count++`,
  /// `_items[k] = v` (a change of `_items`), a write to
  /// the `.value` of a notifier the app keeps (`open.value = true`) as a write
  /// to that notifier. Null for locals and other packages' fields.
  Invoke? fieldWrite(Expression e, Env env) {
    final (lhs, written, rhs) = switch (e) {
      AssignmentExpression(:final leftHandSide, :final writeElement) => (
        leftHandSide,
        writeElement,
        e.rightHandSide,
      ),
      PostfixExpression(:final operand, :final writeElement) ||
      PrefixExpression(
        :final operand,
        :final writeElement,
      ) => (operand, writeElement, null),
      _ => (null, null, null),
    };
    // `!open.value` reads; only an operator that writes has a write element.
    if (lhs == null || written == null) return null;
    Element? field = switch (written) {
      SetterElement(:final variable) => variable,
      final other => other,
    };
    final notifier = switch (lhs) {
      PrefixedIdentifier(:final prefix, :final identifier)
          when identifier.name == 'value' =>
        prefix.element,
      PropertyAccess(:final realTarget, :final propertyName)
          when propertyName.name == 'value' =>
        switch (realTarget) {
          SimpleIdentifier(:final element) => element,
          PrefixedIdentifier(:final element) => element,
          PropertyAccess(:final propertyName) => propertyName.element,
          _ => null,
        },
      // `guardrails[key] = v`: a change of the collection the field holds.
      IndexExpression(:final realTarget) => switch (realTarget) {
        SimpleIdentifier(:final element) => element,
        PrefixedIdentifier(:final element) => element,
        PropertyAccess(:final propertyName) => propertyName.element,
        _ => null,
      },
      _ => null,
    };
    if (notifier != null) {
      field = notifier is PropertyAccessorElement
          ? notifier.variable
          : notifier;
    }
    if (field is! FieldElement && field is! TopLevelVariableElement) {
      return null;
    }
    final symbol = symbolOf(field, _names);
    if (symbol == null || symbolPackage(symbol) != _pkg) return null;
    return Invoke(
      symbol: symbol,
      decl: handleOf(field),
      // `count++`: a new value only known at runtime.
      args: {'value': rhs == null ? Expr(e.toSource()) : value(rhs, env)},
      span: spanOf(lhs),
    );
  }

  // ── names ───────────────────────────────────────────────────────────────

  Ncm _reference(Expression e, Env env) {
    final element = switch (e) {
      SimpleIdentifier(:final element) => element,
      PrefixedIdentifier(:final element) => element,
      PropertyAccess(:final propertyName) => propertyName.element,
      _ => null,
    }?.baseElement;
    final target = switch (e) {
      PrefixedIdentifier(:final prefix) => prefix,
      PropertyAccess(:final realTarget) => realTarget,
      _ => null,
    };

    if (env._params[element] case final bound?) return bound;
    // A loop variable, or a field read on it (`item.label`).
    if (env._each[element] case final name?) {
      return Expr(name, type: typeSymbol(e.staticType, _names), each: name);
    }
    if (target is SimpleIdentifier) {
      if (env._each[target.element?.baseElement] case final name?) {
        final variable = element is PropertyAccessorElement
            ? element.variable
            : element;
        return _expr(e, variable, name);
      }
    }
    // A field read on a list item by its index (`xs[i].label`).
    if (target is IndexExpression &&
        target.index is SimpleIdentifier &&
        env._indexes[(target.index as SimpleIdentifier).element] ==
            target.toSource()) {
      final variable = element is PropertyAccessorElement
          ? element.variable
          : element;
      return _expr(e, variable, target.toSource());
    }
    if (env._locals[element] case (final init, final declaredIn)?) {
      if (!_isReassigned(element!, init)) {
        final v = value(init, declaredIn);
        return v is NcmList ? _collected(element, init, v, declaredIn) : v;
      }
    }
    final variable = element is PropertyAccessorElement
        ? element.variable
        : element;
    if (variable is VariableElement && variable.isConst) {
      return constOf(variable, e.toSource());
    }
    if (element is GetterElement &&
        element.isOriginDeclaration &&
        _inlinable(element, target)) {
      final inlined = _inline(element, null, env);
      if (inlined != null) return inlined;
    }
    // An extension getter is a function of its receiver: `'shop'.tr` → `tr('shop')`.
    if (element is GetterElement &&
        element.enclosingElement is ExtensionElement &&
        target != null) {
      final symbol = symbolOf(element, _names);
      if (symbol != null) {
        return Invoke(
          symbol: symbol,
          decl: handleOf(element),
          receiver: value(target, env),
          args: const {},
          type: typeSymbol(e.staticType, _names),
          span: spanOf(e, switch (e) {
            PrefixedIdentifier(:final identifier) => identifier.offset,
            PropertyAccess(:final propertyName) => propertyName.offset,
            _ => e.offset,
          }),
        );
      }
    }
    // A private field the library sets one way only (`_child = widget.child`
    // in `initState`): that value.
    if (variable is FieldElement) {
      if (_onlyValue(variable) case final only?) return only;
    }
    // A tear-off: `onPressed: _submit`, `validator: Validators.required`.
    if (element is ExecutableElement &&
        element is! PropertyAccessorElement &&
        element is! ConstructorElement) {
      return tearOff(element, e, env);
    }
    final read = _expr(e, variable ?? element);
    final notifier = _notifierOf(e);
    final receiver = target != null && _isOwnEnumGetter(element)
        ? value(target, env)
        : null;
    return notifier == null && receiver == null
        ? read
        : Expr(
            read.source,
            symbol: read.symbol,
            decl: read.decl,
            type: read.type,
            notifier: notifier,
            receiver: receiver,
          );
  }

  /// A getter with a body that the app declares on its own enum (not a field).
  bool _isOwnEnumGetter(Element? element) =>
      element is GetterElement &&
      element.isOriginDeclaration &&
      !element.isStatic &&
      element.enclosingElement is EnumElement &&
      (switch (symbolOf(element, _names)) {
        final s? => symbolPackage(s) == _pkg,
        null => false,
      });

  /// The app field a `.value` read is on (`_open.value`,
  /// `controller.feedback.value`), as written to by [fieldWrite].
  String? _notifierOf(Expression e) {
    final target = switch (e) {
      PrefixedIdentifier(:final prefix, :final identifier)
          when identifier.name == 'value' =>
        prefix.element,
      PropertyAccess(:final realTarget, :final propertyName)
          when propertyName.name == 'value' =>
        switch (realTarget) {
          SimpleIdentifier(:final element) => element,
          PrefixedIdentifier(:final element) => element,
          PropertyAccess(:final propertyName) => propertyName.element,
          _ => null,
        },
      _ => null,
    };
    final field = target is PropertyAccessorElement ? target.variable : target;
    if (field is! FieldElement && field is! TopLevelVariableElement) {
      return null;
    }
    final symbol = symbolOf(field, _names);
    return symbol != null && symbolPackage(symbol) == _pkg ? symbol : null;
  }

  /// A local list with the items its body adds later (`pages.add(B())`,
  /// `addAll`, `insert`, `insertAll`), each under the `if`s around its call:
  /// what the list holds when it's used.
  NcmList _collected(Element local, Expression init, NcmList list, Env env) {
    AstNode scope = init;
    while (scope.parent != null && scope is! FunctionBody) {
      scope = scope.parent!;
    }
    final finder = _AddFinder(local, init.end);
    scope.accept(finder);
    if (finder.calls.isEmpty) return list;
    final items = [...list.items];
    for (final call in finder.calls) {
      final args = call.argumentList.arguments.whereType<Expression>().toList();
      final name = call.methodName.name;
      final arg = name.startsWith('insert')
          ? (args.length > 1 ? args[1] : null)
          : (args.isEmpty ? null : args.first);
      if (arg == null) continue;
      final v = value(arg, env);
      final added = name.endsWith('All') && v is NcmList ? v.items : [v];
      for (final item in added) {
        items.add(_underIfs(call, scope, item, env));
      }
    }
    return NcmList(items);
  }

  /// [item] under the conditions of the `if` statements between [at] and
  /// [scope] (innermost last), as conditionals with no else.
  Ncm _underIfs(AstNode at, AstNode scope, Ncm item, Env env) {
    var result = item;
    AstNode child = at;
    for (var p = at.parent; p != null && p != scope; p = p.parent) {
      if (p is IfStatement && p.caseClause == null) {
        final inThen = identical(child, p.thenStatement);
        final inElse = identical(child, p.elseStatement);
        if (inThen || inElse) {
          final c = cond(p.expression, env);
          result = Conditional(
            inThen ? c : negate(c),
            p.expression.toSource(),
            result,
            null,
            spanOf(p),
          );
        }
      }
      child = p;
    }
    return result;
  }

  final _onlyValues = <Element, Ncm?>{};
  final _domains = <Element, List<Ncm>?>{};
  final _domainBusy = <Element>{};

  /// The value of a private, non-final instance field when every write to it
  /// in this library (and its initializer) is the same expression, and that
  /// expression reads no locals or parameters; else null.
  Ncm? _onlyValue(FieldElement f) {
    final key = f.baseElement;
    if (_onlyValues.containsKey(key)) return _onlyValues[key];
    _onlyValues[key] = null; // a field set from itself, or from a cycle
    if (f.isStatic || f.isFinal || f.isConst || !f.isPrivate) return null;
    if (f.library != library.element) return null;
    final finder = _FieldWrites(key);
    for (final unit in library.units) {
      unit.unit.accept(finder);
    }
    final declaration = _localDeclaration(f);
    final init = declaration is VariableDeclaration
        ? declaration.initializer
        : null;
    final all = [?init, ...finder.values];
    if (finder.other || all.isEmpty) return null;
    if (all.map((e) => e.toSource()).toSet().length != 1) return null;
    final only = all.first;
    final reads = _LocalReads();
    only.accept(reads);
    if (reads.found) return null;
    return _onlyValues[key] = value(only, Env.empty);
  }

  bool _isReassigned(Element local, Expression init) {
    return _reassigned.putIfAbsent(local, () {
      AstNode scope = init;
      while (scope.parent != null && scope is! FunctionBody) {
        scope = scope.parent!;
      }
      final finder = _WriteFinder(local);
      scope.accept(finder);
      return finder.found;
    });
  }

  /// A constant: its folded value for primitives, its structure for the
  /// app's own constants, else just its symbol.
  Ncm constOf(VariableElement v, String source) {
    final symbol = symbolOf(v, _names);
    final init = v.constantInitializer;
    final environmentDependent = _fromEnvironment(v, 0);
    Ncm folded;
    if (environmentDependent) {
      folded = Expr(source);
    } else if (v is FieldElement && v.isEnumConstant) {
      folded = _enumValue(v) ?? Expr(source);
    } else {
      // The declaration in this library, when it is here: its values keep
      // their positions (the element's own initializer is detached).
      final local = _localDeclaration(v);
      final written = local is VariableDeclaration ? local.initializer : null;
      folded =
          _primitive(v.computeConstantValue()) ??
          (init != null && symbol != null && symbolPackage(symbol) == _pkg
              ? value(written ?? init, Env.empty)
              : Expr(source));
    }
    return symbol == null ? folded : Const(symbol, folded, session.spanOf(v));
  }

  /// Whether [v]'s value depends on how the app is built
  /// (`bool.fromEnvironment`), also through the constants it reads
  /// (`kDebugMode` is `!kReleaseMode`): not a value to fold.
  static bool _fromEnvironment(VariableElement v, int depth) {
    final init = v.constantInitializer;
    if (init == null || depth > 8) return false;
    if (init.toSource().contains('fromEnvironment')) return true;
    final finder = _ConstReads();
    init.accept(finder);
    return finder.reads.any((r) => _fromEnvironment(r, depth + 1));
  }

  /// An enum value as the call of its constructor, with the arguments its
  /// constant was written with (`newest('Newest first')`), at the constant's
  /// line: the analyzer's own initializer for it has no place in the code.
  Invoke? _enumValue(FieldElement v) {
    final call = v.computeConstantValue()?.constructorInvocation;
    final enumElement = v.enclosingElement;
    final symbol = symbolOf(enumElement, _names);
    if (call == null || symbol == null) return null;
    final at = session.spanOf(v);
    Ncm arg(DartObject o) {
      final p = _primitive(o);
      return p is Literal && p.value is String
          ? Literal(p.value, at)
          : p ?? Expr(o.toString());
    }

    return Invoke(
      symbol: symbol,
      decl: handleOf(enumElement),
      args: {
        for (final (i, o) in call.positionalArguments.indexed) '$i': arg(o),
        for (final MapEntry(:key, :value) in call.namedArguments.entries)
          key: arg(value),
      },
      span: at,
    );
  }

  static Literal? _primitive(DartObject? o) {
    if (o == null) return null;
    if (o.isNull) return const Literal(null);
    final v =
        o.toStringValue() ??
        o.toBoolValue() ??
        o.toIntValue() ??
        o.toDoubleValue();
    // JSON has no infinity or NaN: `double.infinity` stays a named constant.
    if (v is double && !v.isFinite) return null;
    return v == null ? null : Literal(v);
  }

  // ── closures ────────────────────────────────────────────────────────────

  Closure closure(FunctionExpression e, Env env) {
    final handle = _closureHandle(e, env);
    closures[handle] = (node: e, env: env, by: this);
    final r = result(e.body, env);
    return Closure(
      handle: handle,
      params: [
        for (final p in e.parameters?.parameters ?? const <FormalParameter>[])
          p.name?.lexeme ?? '_',
      ],
      returns: r == null ? const [] : [r],
    );
  }

  String _closureHandle(FunctionExpression e, Env env) {
    final span = spanOf(e);
    final root = e.root;
    final column = root is CompilationUnit
        ? root.lineInfo.getLocation(e.offset).columnNumber
        : 1;
    final base = 'closure:${span.file}:${span.line}:$column';
    if (!env.hasBindings) return base;
    // The same closure inside a helper inlined with different arguments.
    final key = '$base|${env.bindingKey()}';
    return _closureKeys.putIfAbsent(key, () {
      var n = 2;
      while (closures.containsKey('$base@$n')) {
        n++;
      }
      return '$base@$n';
    });
  }

  Ncm tearOff(ExecutableElement element, Expression e, Env env) {
    final handle = handleOf(element);
    if (handle == null) {
      // A local function (`void onTap() {…}` inside `build`): its closure.
      final declaration = _localDeclaration(element);
      if (declaration is FunctionDeclaration) {
        return closure(declaration.functionExpression, env);
      }
      return _expr(e, element);
    }
    // A tear-off of this library's code: its result with unbound parameters.
    final r = element.library == library.element && env.canInline(element)
        ? _resultOf(element, env.inlining(element, const {}))
        : null;
    return Closure(
      handle: handle,
      symbol: symbolOf(element, _names),
      decl: handle,
      params: [for (final p in element.formalParameters) p.name ?? '_'],
      returns: r == null ? const [] : [r],
    );
  }

  // ── conditions ──────────────────────────────────────────────────────────

  Cond cond(Expression e, Env env) {
    switch (e) {
      case ParenthesizedExpression(:final expression):
        return cond(expression, env);
      case PrefixExpression(:final operator, :final operand)
          when operator.type == TokenType.BANG:
        return negate(cond(operand, env));
      case BinaryExpression(
        :final operator,
        :final leftOperand,
        :final rightOperand,
      ):
        final op = switch (operator.type) {
          TokenType.AMPERSAND_AMPERSAND => 'and',
          TokenType.BAR_BAR => 'or',
          TokenType.EQ_EQ => 'eq',
          TokenType.BANG_EQ => 'ne',
          TokenType.LT => 'lt',
          TokenType.LT_EQ => 'le',
          TokenType.GT => 'gt',
          TokenType.GT_EQ => 'ge',
          _ => null,
        };
        if (op == 'and' || op == 'or') {
          return Junction(op!, [
            for (final side in [leftOperand, rightOperand])
              ...switch (cond(side, env)) {
                Junction(op: final o, :final args) when o == op => args,
                final c => [c],
              },
          ]);
        }
        if (op != null) {
          return Compare(op, value(leftOperand, env), value(rightOperand, env));
        }
      case IsExpression(:final expression, :final type, :final notOperator):
        final symbol = typeSymbol(type.type, _names);
        if (symbol != null) {
          return TypeTest(
            value(expression, env),
            symbol,
            negated: notOperator != null,
          );
        }
      case SimpleIdentifier(:final element):
        if (env._locals[element] case (final init, final declaredIn)?) {
          if (!_isReassigned(element!, init)) return cond(init, declaredIn);
        }
      default:
    }
    return Truthy(value(e, env));
  }

  /// `!c`, simplified where that is exact: `!!c` → `c`, `!(a != b)` → `a == b`,
  /// `!(x is T)` → `x is! T`.
  static Cond negate(Cond c) => switch (c) {
    Located(:final cond, :final span) => Located(negate(cond), span),
    Not(:final arg) => arg,
    Compare(op: 'eq', :final left, :final right) => Compare('ne', left, right),
    Compare(op: 'ne', :final left, :final right) => Compare('eq', left, right),
    TypeTest(:final value, :final type, :final negated) => TypeTest(
      value,
      type,
      negated: !negated,
    ),
    _ => Not(c),
  };

  /// A `case` pattern as a condition on [subject].
  Cond patternCond(Ncm subject, GuardedPattern guarded, Env env) {
    final c = _pattern(subject, guarded.pattern, env);
    final when = guarded.whenClause?.expression;
    if (when == null) return c;
    return Junction('and', [c, cond(when, env)]);
  }

  Cond _pattern(Ncm subject, DartPattern pattern, Env env) {
    switch (pattern) {
      case ConstantPattern(:final expression):
        return Compare('eq', subject, value(expression, env));
      case ObjectPattern(:final type):
        final symbol = typeSymbol(type.type, _names);
        if (symbol != null) return TypeTest(subject, symbol);
      case DeclaredVariablePattern(:final type?):
        final symbol = typeSymbol(type.type, _names);
        if (symbol != null) return TypeTest(subject, symbol);
      case WildcardPattern(:final type?):
        final symbol = typeSymbol(type.type, _names);
        if (symbol != null) return TypeTest(subject, symbol);
      case RelationalPattern(:final operator, :final operand):
        final op = switch (operator.type) {
          TokenType.EQ_EQ => 'eq',
          TokenType.BANG_EQ => 'ne',
          TokenType.LT => 'lt',
          TokenType.LT_EQ => 'le',
          TokenType.GT => 'gt',
          TokenType.GT_EQ => 'ge',
          _ => null,
        };
        if (op != null) return Compare(op, subject, value(operand, env));
      case LogicalOrPattern(:final leftOperand, :final rightOperand):
        return Junction('or', [
          _pattern(subject, leftOperand, env),
          _pattern(subject, rightOperand, env),
        ]);
      case ParenthesizedPattern(:final pattern):
        return _pattern(subject, pattern, env);
      default:
    }
    return Truthy(Expr('case ${pattern.toSource()}'));
  }
}

final class _ReturnFinder extends RecursiveAstVisitor<void> {
  var found = false;

  @override
  void visitReturnStatement(ReturnStatement node) => found = true;

  // Returns inside closures belong to the closure.
  @override
  void visitFunctionExpression(FunctionExpression node) {}
}

final class _WriteFinder extends RecursiveAstVisitor<void> {
  _WriteFinder(this.target);
  final Element target;
  var found = false;

  @override
  void visitAssignmentExpression(AssignmentExpression node) {
    if (node.writeElement?.baseElement == target) found = true;
    super.visitAssignmentExpression(node);
  }

  @override
  void visitPrefixExpression(PrefixExpression node) {
    if (node.writeElement?.baseElement == target) found = true;
    super.visitPrefixExpression(node);
  }

  @override
  void visitPostfixExpression(PostfixExpression node) {
    if (node.writeElement?.baseElement == target) found = true;
    super.visitPostfixExpression(node);
  }
}

/// Whether an entry [key] of [variable] is written (`item['count'] = 0`,
/// `item['count']++`).
final class _EntryWrites extends RecursiveAstVisitor<void> {
  _EntryWrites(this.variable, this.key);
  final Element variable;
  final Object key;
  var found = false;

  void _check(Expression target) {
    if (target is! IndexExpression) return;
    final on = target.realTarget;
    final index = target.index;
    final k = switch (index) {
      SimpleStringLiteral(:final value) => value,
      IntegerLiteral(:final value) => value,
      _ => null,
    };
    if (on is SimpleIdentifier &&
        on.element?.baseElement == variable &&
        (k == null || k == key)) {
      found = true;
    }
  }

  @override
  void visitAssignmentExpression(AssignmentExpression node) {
    _check(node.leftHandSide);
    super.visitAssignmentExpression(node);
  }

  @override
  void visitPrefixExpression(PrefixExpression node) {
    _check(node.operand);
    super.visitPrefixExpression(node);
  }

  @override
  void visitPostfixExpression(PostfixExpression node) {
    _check(node.operand);
    super.visitPostfixExpression(node);
  }
}

/// Every plain write to a field (`_f = …`); [other] when it is also changed
/// another way (`_f += 1`, `_f++`).
final class _FieldWrites extends RecursiveAstVisitor<void> {
  _FieldWrites(this.field);
  final Element field;
  final values = <Expression>[];
  var other = false;

  bool _writes(Element? e) => switch (e) {
    SetterElement(:final variable) => variable.baseElement == field,
    _ => e?.baseElement == field,
  };

  @override
  void visitAssignmentExpression(AssignmentExpression node) {
    if (_writes(node.writeElement)) {
      if (node.operator.type == TokenType.EQ) {
        values.add(node.rightHandSide);
      } else {
        other = true;
      }
    }
    super.visitAssignmentExpression(node);
  }

  @override
  void visitPrefixExpression(PrefixExpression node) {
    if (_writes(node.writeElement)) other = true;
    super.visitPrefixExpression(node);
  }

  @override
  void visitPostfixExpression(PostfixExpression node) {
    if (_writes(node.writeElement)) other = true;
    super.visitPostfixExpression(node);
  }
}

/// Whether an expression reads a local variable or a parameter.
final class _LocalReads extends RecursiveAstVisitor<void> {
  var found = false;

  @override
  void visitSimpleIdentifier(SimpleIdentifier node) {
    final e = node.element;
    if (e is LocalVariableElement || e is FormalParameterElement) found = true;
    super.visitSimpleIdentifier(node);
  }
}

/// The calls that add to a local list after its declaration.
final class _AddFinder extends RecursiveAstVisitor<void> {
  _AddFinder(this.target, this.after);
  final Element target;
  final int after;
  final calls = <MethodInvocation>[];

  static const _adds = {'add', 'addAll', 'insert', 'insertAll'};

  @override
  void visitMethodInvocation(MethodInvocation node) {
    final t = node.realTarget;
    if (node.offset >= after &&
        _adds.contains(node.methodName.name) &&
        t is SimpleIdentifier &&
        t.element?.baseElement == target) {
      calls.add(node);
    }
    super.visitMethodInvocation(node);
  }
}

/// Writes to one field, so its value domain can be the constants it holds.
/// `open` when a write isn't a plain assignment (`++`, `+=`): the field can
/// hold more than those constants.
final class _DomainWrites extends RecursiveAstVisitor<void> {
  _DomainWrites(this.field, this.symbol, this.write, this.values, this.open);
  final Element field;
  final String symbol;
  final Invoke? Function(Expression e) write;
  final List<Expression> values;
  final void Function() open;

  @override
  void visitAssignmentExpression(AssignmentExpression node) {
    if (_mightBe(node.leftHandSide)) {
      final found = write(node);
      if (found != null && found.symbol == symbol) {
        if (node.operator.type == TokenType.EQ) {
          values.add(node.rightHandSide);
        } else {
          open();
        }
      }
    }
    super.visitAssignmentExpression(node);
  }

  @override
  void visitPrefixExpression(PrefixExpression node) {
    if (node.operator.type == TokenType.PLUS_PLUS ||
        node.operator.type == TokenType.MINUS_MINUS) {
      final found = write(node);
      if (found != null && found.symbol == symbol) open();
    }
    super.visitPrefixExpression(node);
  }

  @override
  void visitPostfixExpression(PostfixExpression node) {
    if (node.operator.type == TokenType.PLUS_PLUS ||
        node.operator.type == TokenType.MINUS_MINUS) {
      final found = write(node);
      if (found != null && found.symbol == symbol) open();
    }
    super.visitPostfixExpression(node);
  }

  @override
  void visitConstructorFieldInitializer(ConstructorFieldInitializer node) {
    final el = node.fieldName.element?.baseElement;
    final variable = el is PropertyAccessorElement
        ? el.variable.baseElement
        : el;
    if (variable == field) values.add(node.expression);
    super.visitConstructorFieldInitializer(node);
  }

  bool _mightBe(Expression lhs) {
    final name = switch (lhs) {
      SimpleIdentifier(:final name) => name,
      PrefixedIdentifier(:final identifier) => identifier.name,
      PropertyAccess(:final propertyName) => propertyName.name,
      _ => null,
    };
    return name == field.name || name == 'value';
  }
}

/// The constants an initializer reads.
final class _ConstReads extends RecursiveAstVisitor<void> {
  final reads = <VariableElement>{};

  @override
  void visitSimpleIdentifier(SimpleIdentifier node) {
    final e = node.element?.baseElement;
    final v = e is PropertyAccessorElement ? e.variable : e;
    if (v is VariableElement && v.isConst) reads.add(v);
  }
}
