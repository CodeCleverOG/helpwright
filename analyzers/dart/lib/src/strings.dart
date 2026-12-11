/// `strings(decl)`: every string literal and template written in one declaration,
/// and where that occurrence goes.
///
/// A local, a parameter or a field is followed to the places it is read. A map
/// key is reported as a key; when the map itself is passed to a call, that
/// call is reported too. The helper does not decide which destinations are UI.
library;

import 'dart:convert';

import 'package:analyzer/dart/ast/ast.dart' hide Literal;
import 'package:analyzer/dart/ast/visitor.dart';
import 'package:analyzer/dart/element/element.dart';

import 'ncm.dart';
import 'normalizer.dart';
import 'symbols.dart';

/// One string and the places it goes, in a stable order.
final class StringUse {
  StringUse(this.value, this.to);
  final Ncm value;
  final List<Json> to;

  Json toJson() => {'value': value.toJson(), 'to': to};
}

final class StringUses {
  StringUses(this.n, this.reads, this.names);
  final Normalizer n;
  final Map<Element, List<Expression>> reads;
  final SymbolNames names;
  final _uses = <({int offset, StringUse use})>[];

  List<StringUse> collect(AstNode root) {
    // Members are their own declarations. Asking the class would list them twice.
    if (root is ClassDeclaration ||
        root is MixinDeclaration ||
        root is EnumDeclaration ||
        root is ExtensionDeclaration ||
        root is ExtensionTypeDeclaration) {
      return const [];
    }
    _walk(root);
    _uses.sort((a, b) {
      final byOffset = a.offset.compareTo(b.offset);
      if (byOffset != 0) return byOffset;
      return jsonEncode(a.use.toJson()).compareTo(jsonEncode(b.use.toJson()));
    });
    return [for (final u in _uses) u.use];
  }

  void _walk(AstNode node) {
    if (node is SimpleStringLiteral ||
        node is StringInterpolation ||
        node is AdjacentStrings) {
      _emit(node as Expression);
      return;
    }
    for (final child in node.childEntities) {
      if (child is AstNode) _walk(child);
    }
  }

  void _emit(Expression expr) {
    final value = n.value(expr, Env.empty);
    if (value is! Literal && value is! Template) return;
    if (value is Literal && value.value is! String) return;
    _uses.add((
      offset: expr.offset,
      use: StringUse(value, _dedupe(_dests(expr, 0, {}))),
    ));
  }

  List<Json> _dests(AstNode node, int depth, Set<Element> seen) {
    if (depth > 40) return [_unknown()];
    final parent = node.parent;
    if (parent == null) return [_unknown()];

    if (parent is NamedArgument && parent.argumentExpression == node) {
      return [_call(parent.parent?.parent, parent.name.lexeme)];
    }
    if (parent is ArgumentList) {
      final key = _argumentOf(parent, node);
      if (key != null) return [_call(parent.parent, key)];
    }
    if (parent is MapLiteralEntry && parent.key == node) {
      final map = parent.parent;
      final args = map == null
          ? const <Json>[]
          : _dests(map, depth + 1, {
              ...seen,
            }).where((d) => d['kind'] == 'arg').toList();
      return [_key(), ...args];
    }
    if (parent is IndexExpression && parent.index == node) return [_key()];
    if (parent is AssignmentExpression && parent.rightHandSide == node) {
      return _follow(
        parent.writeElement ?? _target(parent.leftHandSide),
        depth,
        seen,
      );
    }
    if (parent is VariableDeclaration && parent.initializer == node) {
      return _follow(parent.declaredFragment?.element, depth, seen);
    }
    if (parent is ConstructorFieldInitializer && parent.expression == node) {
      return _follow(parent.fieldName.element, depth, seen);
    }
    if (parent is ReturnStatement || parent is ExpressionFunctionBody) {
      return [_kind('return')];
    }
    if (parent is ThrowExpression) return [_kind('throw')];
    if (parent is AssertStatement && parent.message == node) {
      return [_kind('assert')];
    }
    if (parent is AssertInitializer && parent.message == node) {
      return [_kind('assert')];
    }
    if (parent is MethodInvocation &&
        (parent.target == node || parent.realTarget == node)) {
      return [_call(parent, 'receiver')];
    }
    if (parent is PropertyAccess && parent.realTarget == node) {
      return [_call(parent, 'receiver')];
    }
    if (_wraps(parent)) return _dests(parent, depth, seen);
    return [_unknown()];
  }

  /// The positional argument key (`"0"`) when [node] is one, else null.
  String? _argumentOf(ArgumentList list, AstNode node) {
    var index = 0;
    for (final argument in list.arguments) {
      if (argument is NamedArgument) continue;
      if (argument == node) return '$index';
      index++;
    }
    return null;
  }

  List<Json> _follow(Element? element, int depth, Set<Element> seen) {
    if (element == null || depth > 40) return [_unknown()];
    final variable = element is PropertyAccessorElement
        ? element.variable.baseElement
        : element.baseElement;
    if (!seen.add(variable)) return [_unknown()];
    final uses = reads[variable] ?? const [];
    if (uses.isEmpty) {
      final symbol = symbolOf(variable, names);
      return symbol == null
          ? [_unknown()]
          : [
              {'kind': 'field', 'symbol': symbol},
            ];
    }
    return [for (final use in uses) ..._dests(use, depth + 1, seen)];
  }

  Json _call(AstNode? invocation, String name) {
    final element = switch (invocation) {
      MethodInvocation(:final methodName) => methodName.element?.baseElement,
      PropertyAccess(:final propertyName) => propertyName.element?.baseElement,
      InstanceCreationExpression(:final constructorName) =>
        constructorName.element?.baseElement,
      FunctionExpressionInvocation(:final function, :final element) =>
        _callable(function) ?? element?.baseElement,
      SuperConstructorInvocation(:final element) => element?.baseElement,
      RedirectingConstructorInvocation(:final element) => element?.baseElement,
      _ => null,
    };
    final symbol = symbolOf(element, names);
    if (symbol == null) return _unknown();
    final app = _inApp(element);
    return {
      'kind': 'arg',
      'symbol': symbol,
      'decl': app ? handleOf(element) : null,
      'name': name,
    };
  }

  Element? _callable(Expression function) => switch (function) {
    SimpleIdentifier(:final element) => element?.baseElement,
    PrefixedIdentifier(:final element) => element?.baseElement,
    PropertyAccess(:final propertyName) => propertyName.element?.baseElement,
    _ => null,
  };

  bool _inApp(Element? element) {
    final library = element?.library;
    if (library == null) return false;
    return packageOf(library.uri, names.rootPackage) == names.rootPackage;
  }

  Element? _target(Expression expression) => switch (expression) {
    SimpleIdentifier(:final element) => element?.baseElement,
    PrefixedIdentifier(:final element) => element?.baseElement,
    PropertyAccess(:final propertyName) => propertyName.element?.baseElement,
    _ => null,
  };

  bool _wraps(AstNode node) =>
      node is ListLiteral ||
      node is SetOrMapLiteral ||
      node is ParenthesizedExpression ||
      node is ConditionalExpression ||
      node is BinaryExpression ||
      node is CascadeExpression ||
      node is AsExpression ||
      node is IfElement ||
      node is ForElement ||
      node is SpreadElement ||
      node is NullAwareElement ||
      node is ExpressionStatement ||
      node is ArgumentList;
}

Json _kind(String kind) => {'kind': kind};

Json _unknown() => _kind('unknown');

Json _key() => _kind('key');

List<Json> _dedupe(List<Json> items) {
  final seen = <String>{};
  final out = <Json>[];
  for (final item in items.isEmpty ? [_unknown()] : items) {
    final key = jsonEncode(item);
    if (seen.add(key)) out.add(item);
  }
  out.sort((a, b) => jsonEncode(a).compareTo(jsonEncode(b)));
  return out;
}

/// Reads of variables in the app's own libraries, keyed by the variable.
/// One walk, reused for every `strings` question.
final class ReadIndex extends RecursiveAstVisitor<void> {
  final reads = <Element, List<Expression>>{};

  @override
  void visitPrefixedIdentifier(PrefixedIdentifier node) {
    _add(node.element, node);
    node.prefix.accept(this);
  }

  @override
  void visitPropertyAccess(PropertyAccess node) {
    _add(node.propertyName.element, node);
    node.target?.accept(this);
  }

  @override
  void visitSimpleIdentifier(SimpleIdentifier node) {
    final parent = node.parent;
    if (parent is PrefixedIdentifier && parent.identifier == node) return;
    if (parent is PropertyAccess && parent.propertyName == node) return;
    if (parent is MethodInvocation && parent.methodName == node) return;
    if (parent is ConstructorName) return;
    if (parent is NamedType) return;
    _add(node.element, node);
  }

  void _add(Element? element, Expression expression) {
    if (element == null ||
        _written(expression) ||
        _declared(element, expression)) {
      return;
    }
    final variable = element is PropertyAccessorElement
        ? element.variable.baseElement
        : element.baseElement;
    if (variable is! VariableElement) return;
    (reads[variable] ??= []).add(expression);
  }

  bool _declared(Element element, Expression expression) {
    final offset = switch (expression) {
      SimpleIdentifier() => expression.offset,
      PrefixedIdentifier() => expression.identifier.offset,
      PropertyAccess() => expression.propertyName.offset,
      _ => -1,
    };
    return element.baseElement.nonSynthetic.firstFragment.nameOffset == offset;
  }

  bool _written(AstNode node) {
    final parent = node.parent;
    if (parent is AssignmentExpression && parent.leftHandSide == node) {
      return true;
    }
    if (parent is PrefixExpression && parent.operand == node) return true;
    if (parent is PostfixExpression && parent.operand == node) return true;
    if (parent is PrefixedIdentifier && parent.identifier == node) {
      return _written(parent);
    }
    if (parent is PropertyAccess && parent.propertyName == node) {
      return _written(parent);
    }
    return false;
  }
}
