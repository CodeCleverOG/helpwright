/// `calls(closure)`: the calls a handler makes, in evaluation order, each with
/// the conditions it runs under.
///
/// - Every method and function call is listed, receivers and arguments
///   before the call itself. Constructor calls are listed only where their
///   result isn't passed on (a statement, an initializer, a returned value):
///   inside arguments they are already part of the call that receives them.
/// - Closures passed as arguments aren't entered: each has its own handle.
/// - Conditions: `if`/`else`, `?:`, `&&`/`||`, `switch` cases, and early
///   exits (`if (c) return;` puts `!c` on everything after it). `catch`
///   blocks aren't conditions; their calls are marked `in_catch`.
/// - Writes to the app's fields are listed too, marked `set`.
library;

import 'package:analyzer/dart/ast/ast.dart' hide Literal;
import 'package:analyzer/dart/ast/token.dart';

import 'ncm.dart';
import 'normalizer.dart';

final class Call {
  const Call(
    this.call,
    this.conditions, {
    this.inCatch = false,
    this.set = false,
  });
  final Invoke call;
  final List<Cond> conditions;
  final bool inCatch;

  /// A write to a field (`call.symbol`), with the value written as `value`.
  final bool set;

  Json toJson() => {
    'call': call.toJson(),
    'conditions': [for (final c in conditions) c.toJson()],
    if (inCatch) 'in_catch': true,
    if (set) 'set': true,
  };
}

final class CallWalker {
  CallWalker(this.n);
  final Normalizer n;
  final calls = <Call>[];

  void body(FunctionBody body, Env env) {
    switch (body) {
      case ExpressionFunctionBody(:final expression):
        _expression(expression, env, const [], false, passedOn: false);
      case BlockFunctionBody(:final block):
        _statements(block.statements, env, const [], false);
      default:
    }
  }

  /// A constructor: its initializers (`super(…)`, `field = …`), then its body.
  void constructor(ConstructorDeclaration c, Env env) {
    for (final init in c.initializers) {
      switch (init) {
        case SuperConstructorInvocation(:final argumentList) ||
            RedirectingConstructorInvocation(:final argumentList):
          _arguments(argumentList, (x, {passed = true, under}) {
            _expression(x, env, const [], false, passedOn: passed);
          });
        case ConstructorFieldInitializer(:final expression):
          _expression(expression, env, const [], false, passedOn: false);
        default:
      }
    }
    body(c.body, env);
  }

  /// Walks [statements]; returns the conditions that hold after them (more
  /// than at the start after an early exit), or null when they always exit.
  List<Cond>? _statements(
    List<Statement> statements,
    Env env,
    List<Cond> conds,
    bool inCatch,
  ) {
    var current = conds;
    var e = env;
    for (final s in statements) {
      if (s case VariableDeclarationStatement(:final variables)) {
        for (final v in variables.variables) {
          if (v.initializer case final init?) {
            _expression(init, e, current, inCatch, passedOn: false);
            final local = v.declaredFragment?.element;
            if (local != null) e = e.withLocal(local, init);
          }
        }
        continue;
      }
      final after = _statement(s, e, current, inCatch);
      if (after == null) return null;
      current = after;
    }
    return current;
  }

  List<Cond>? _statement(Statement s, Env env, List<Cond> conds, bool inCatch) {
    switch (s) {
      case ExpressionStatement(:final expression):
        _expression(expression, env, conds, inCatch, passedOn: false);
        return expression is ThrowExpression ? null : conds;
      case ReturnStatement(:final expression):
        if (expression != null) {
          _expression(expression, env, conds, inCatch, passedOn: false);
        }
        return null;
      case Block(:final statements):
        return _statements(statements, env, conds, inCatch);
      // `final (a, b) = await load();`: the value is read like an initializer.
      case PatternVariableDeclarationStatement(:final declaration):
        _expression(
          declaration.expression,
          env,
          conds,
          inCatch,
          passedOn: false,
        );
        return conds;
      case YieldStatement(:final expression):
        _expression(expression, env, conds, inCatch, passedOn: false);
        return conds;
      case LabeledStatement(:final statement):
        return _statement(statement, env, conds, inCatch);
      case IfStatement(
        :final expression,
        :final caseClause,
        :final thenStatement,
        :final elseStatement,
      ):
        _expression(expression, env, conds, inCatch, passedOn: true);
        final c = Located(
          caseClause == null
              ? n.cond(expression, env)
              : n.patternCond(
                  n.value(expression, env),
                  caseClause.guardedPattern,
                  env,
                ),
          n.spanOf(expression),
        );
        final thenAfter = _statement(thenStatement, env, [
          ...conds,
          c,
        ], inCatch);
        final elseAfter = elseStatement == null
            ? conds
            : _statement(elseStatement, env, [
                ...conds,
                Normalizer.negate(c),
              ], inCatch);
        if (thenAfter == null && elseAfter == null) return null;
        // `if (c) return;` → what follows runs only when !c.
        if (thenAfter == null) {
          return elseStatement == null
              ? [...conds, Normalizer.negate(c)]
              : elseAfter;
        }
        if (elseAfter == null) return thenAfter;
        return conds;
      case TryStatement(:final body, :final catchClauses, :final finallyBlock):
        _statements(body.statements, env, conds, inCatch);
        for (final c in catchClauses) {
          _statements(c.body.statements, env, conds, true);
        }
        if (finallyBlock != null) {
          return _statements(finallyBlock.statements, env, conds, inCatch);
        }
        return conds;
      case SwitchStatement(:final expression, :final members):
        _expression(expression, env, conds, inCatch, passedOn: true);
        final subject = n.value(expression, env);
        final previous = <Cond>[];
        for (final m in members) {
          final Cond? c = switch (m) {
            SwitchCase(expression: final v) => Compare(
              'eq',
              subject,
              n.value(v, env),
            ),
            SwitchPatternCase(:final guardedPattern) => n.patternCond(
              subject,
              guardedPattern,
              env,
            ),
            _ => null,
          };
          final test =
              c ??
              (previous.isEmpty
                  ? null
                  : Normalizer.negate(
                      previous.length == 1
                          ? previous.single
                          : Junction('or', previous),
                    ));
          final here = test == null ? null : Located(test, n.spanOf(m));
          if (c != null) previous.add(c);
          _statements(m.statements, env, [...conds, ?here], inCatch);
        }
        return conds;
      case ForStatement(:final forLoopParts, :final body):
        switch (forLoopParts) {
          case ForEachParts(:final iterable):
            _expression(iterable, env, conds, inCatch, passedOn: true);
          case ForParts(:final condition):
            if (condition != null) {
              _expression(condition, env, conds, inCatch, passedOn: true);
            }
        }
        _statement(body, env, conds, inCatch);
        return conds;
      case WhileStatement(:final condition, :final body):
        _expression(condition, env, conds, inCatch, passedOn: true);
        _statement(body, env, conds, inCatch);
        return conds;
      case DoStatement(:final body, :final condition):
        _statement(body, env, conds, inCatch);
        _expression(condition, env, conds, inCatch, passedOn: true);
        return conds;
      case FunctionDeclarationStatement():
        return conds; // a local function runs only when called
      default:
        return conds;
    }
  }

  /// Walks [e] in evaluation order. [passedOn]: its value goes into another
  /// expression, so a constructor call here is part of that one.
  void _expression(
    Expression e,
    Env env,
    List<Cond> conds,
    bool inCatch, {
    required bool passedOn,
  }) {
    void walk(Expression x, {bool passed = true, List<Cond>? under}) =>
        _expression(x, env, under ?? conds, inCatch, passedOn: passed);

    switch (e) {
      case FunctionExpression():
        return;
      case ParenthesizedExpression(:final expression):
        walk(expression, passed: passedOn);
      case AwaitExpression(:final expression):
        walk(expression, passed: passedOn);
      case AsExpression(:final expression):
        walk(expression, passed: passedOn);
      case PostfixExpression(:final operand):
        walk(operand, passed: passedOn);
        _set(e, env, conds, inCatch);
      case PrefixExpression(:final operand):
        walk(operand);
        _set(e, env, conds, inCatch);
      case MethodInvocation(:final realTarget, :final argumentList):
        if (realTarget != null && e.target != null) walk(realTarget);
        _arguments(argumentList, walk);
        _emit(n.value(e, env), conds, inCatch);
      case FunctionExpressionInvocation(:final function, :final argumentList):
        walk(function);
        _arguments(argumentList, walk);
        _emit(n.value(e, env), conds, inCatch);
      case InstanceCreationExpression(:final argumentList):
        _arguments(argumentList, walk);
        if (!passedOn) _emit(n.value(e, env), conds, inCatch);
      case CascadeExpression(:final target, :final cascadeSections):
        walk(target, passed: passedOn);
        final receiver = n.value(target, env);
        for (final section in cascadeSections) {
          if (section is MethodInvocation) {
            _arguments(section.argumentList, walk);
            final call = n.value(section, env);
            if (call is Invoke) {
              _emit(
                Invoke(
                  symbol: call.symbol,
                  decl: call.decl,
                  receiver: receiver,
                  args: call.args,
                  type: call.type,
                  typeArgs: call.typeArgs,
                  span: call.span,
                ),
                conds,
                inCatch,
              );
            }
          } else if (section is AssignmentExpression) {
            walk(section.rightHandSide);
          }
        }
      case AssignmentExpression(:final leftHandSide, :final rightHandSide):
        if (leftHandSide
            case PropertyAccess(:final realTarget) ||
                IndexExpression(:final realTarget)) {
          walk(realTarget);
        }
        walk(rightHandSide);
        _set(e, env, conds, inCatch);
      case BinaryExpression(
        :final operator,
        :final leftOperand,
        :final rightOperand,
      ):
        walk(leftOperand);
        final type = operator.type;
        if (type == TokenType.AMPERSAND_AMPERSAND ||
            type == TokenType.BAR_BAR) {
          final left = Located(n.cond(leftOperand, env), n.spanOf(leftOperand));
          walk(
            rightOperand,
            under: [
              ...conds,
              type == TokenType.BAR_BAR ? Normalizer.negate(left) : left,
            ],
          );
        } else {
          walk(rightOperand);
        }
      case ConditionalExpression(
        :final condition,
        :final thenExpression,
        :final elseExpression,
      ):
        walk(condition);
        final c = Located(n.cond(condition, env), n.spanOf(condition));
        walk(thenExpression, passed: passedOn, under: [...conds, c]);
        walk(
          elseExpression,
          passed: passedOn,
          under: [...conds, Normalizer.negate(c)],
        );
      case IndexExpression(:final realTarget, :final index):
        walk(realTarget);
        walk(index);
      case PropertyAccess(:final realTarget):
        walk(realTarget);
      case IsExpression(:final expression):
        walk(expression);
      case ListLiteral(:final elements) || SetOrMapLiteral(:final elements):
        for (final el in elements) {
          _collectionElement(el, walk);
        }
      case StringInterpolation(:final elements):
        for (final el in elements) {
          if (el is InterpolationExpression) walk(el.expression);
        }
      case ThrowExpression(:final expression):
        walk(expression);
      default:
    }
  }

  void _collectionElement(
    CollectionElement el,
    void Function(Expression, {bool passed, List<Cond>? under}) walk,
  ) {
    switch (el) {
      case Expression():
        walk(el);
      case MapLiteralEntry(:final key, :final value):
        walk(key);
        walk(value);
      case SpreadElement(:final expression):
        walk(expression);
      case NullAwareElement(value: final item):
        walk(item);
      default:
    }
  }

  void _arguments(
    ArgumentList list,
    void Function(Expression, {bool passed, List<Cond>? under}) walk,
  ) {
    for (final a in list.arguments) {
      walk(a is NamedArgument ? a.argumentExpression : a as Expression);
    }
  }

  void _set(Expression e, Env env, List<Cond> conds, bool inCatch) {
    if (n.fieldWrite(e, env) case final write?) {
      calls.add(Call(write, conds, inCatch: inCatch, set: true));
    }
  }

  void _emit(Ncm value, List<Cond> conds, bool inCatch) {
    if (value is Invoke) calls.add(Call(value, conds, inCatch: inCatch));
  }
}
