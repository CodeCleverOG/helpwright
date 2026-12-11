/// Fingerprints of a file's declarations, for change detection: one hash per declaration of its tokens, so `helpwright diff` can
/// tell a real change from formatting, comments and moved code.
///
/// Parse only, no resolution: it works on any version of a file, such as
/// one read from git, and never needs the rest of the app.
library;

import 'package:analyzer/dart/analysis/features.dart';
import 'package:analyzer/dart/analysis/utilities.dart';
import 'package:analyzer/dart/ast/ast.dart';
import 'package:analyzer/dart/ast/token.dart';
import 'package:crypto/crypto.dart';
import 'dart:convert';

import 'symbols.dart';

typedef Json = Map<String, Object?>;

/// What one file's declarations are, or why it has none.
Json fingerprintFile(String file, String content, SymbolNames names) {
  final result = parseString(
    content: content,
    path: '/$file',
    featureSet: FeatureSet.latestLanguageVersion(),
    throwIfDiagnostics: false,
  );
  if (result.errors.isNotEmpty) {
    final e = result.errors.first;
    final line = result.lineInfo.getLocation(e.offset).lineNumber;
    // A file that doesn't parse has no reliable declarations: never a guess.
    return {'file': file, 'error': 'line $line: ${e.message}'};
  }
  final uri = _uri(file, names);
  final lines = result.lineInfo;
  final found = <String, _Decl>{};
  final order = <String>[];

  void add(String? container, String? member, String kind, List<Token> tokens) {
    if (container == null || tokens.isEmpty) return;
    final symbol = _symbol(uri, container, member, names);
    final first = lines.getLocation(tokens.first.offset).lineNumber;
    final last = lines.getLocation(tokens.last.end).lineNumber;
    // One symbol, several declarations (a class and its unnamed
    // constructor, a getter and its setter): one fingerprint of them all.
    final d = found[symbol];
    if (d == null) {
      found[symbol] = _Decl(kind, first, last, [...tokens]);
      order.add(symbol);
    } else {
      d.tokens.addAll(tokens);
      if (last > d.end) d.end = last;
    }
  }

  var unnamed = 0;
  for (final d in result.unit.declarations) {
    switch (d) {
      case TopLevelVariableDeclaration(:final variables):
        for (final v in variables.variables) {
          add(
            _name(v.name),
            null,
            'variable',
            _variableTokens(d, variables, v),
          );
        }
      case FunctionDeclaration(:final name):
        // A top-level getter is `getter`, as `declarations` names it.
        final kind = d.isGetter || d.isSetter ? 'getter' : 'function';
        add(_name(name), null, kind, _tokens(d));
      case ClassDeclaration(:final body):
        _container(d, d.namePart.typeName, 'class', body, add);
      case MixinDeclaration(:final body):
        _container(d, d.name, 'mixin', body, add);
      case EnumDeclaration(:final body):
        _container(d, d.namePart.typeName, 'enum', body, add);
      case ExtensionTypeDeclaration(:final body):
        _container(d, d.namePart.typeName, 'class', body, add);
      case ExtensionDeclaration(:final body):
        final name = d.name == null
            ? unnamedExtensionName(unnamed++)
            : _name(d.name);
        _container(d, null, 'extension', body, add, name: name);
      default:
        // Type aliases declare no code of their own (as `declarations`).
        break;
    }
  }
  return {
    'file': file,
    'declarations': [
      for (final symbol in order)
        {
          'symbol': symbol,
          'kind': found[symbol]!.kind,
          'line': found[symbol]!.line,
          'end': found[symbol]!.end,
          'fingerprint': _hash(found[symbol]!.tokens),
        },
    ],
  };
}

final class _Decl {
  _Decl(this.kind, this.line, this.end, this.tokens);
  final String kind;
  final int line;
  int end;
  final List<Token> tokens;
}

typedef _Add =
    void Function(
      String? container,
      String? member,
      String kind,
      List<Token> tokens,
    );

/// A class-like declaration: its header (and an enum's values) as the
/// container's own declaration, then each member on its own.
void _container(
  CompilationUnitMember d,
  Token? nameToken,
  String kind,
  AstNode body,
  _Add add, {
  String? name,
}) {
  final container = name ?? _name(nameToken);
  final members = switch (body) {
    BlockClassBody(:final members) => members,
    EnumBody(:final members) => members,
    _ => const <ClassMember>[],
  };
  // The header: everything that isn't a member, so a member's change is its
  // own and a new `extends` is the class's.
  final memberTokens = <Token>{for (final m in members) ..._tokens(m)};
  add(container, null, kind, [
    for (final t in _tokens(d))
      if (!memberTokens.contains(t)) t,
  ]);
  for (final m in members) {
    switch (m) {
      case FieldDeclaration(:final fields):
        for (final v in fields.variables) {
          add(container, _name(v.name), 'field', _variableTokens(m, fields, v));
        }
      case MethodDeclaration(:final name):
        final memberKind = m.isGetter || m.isSetter ? 'getter' : 'method';
        add(container, _name(name), memberKind, _tokens(m));
      case ConstructorDeclaration(:final name):
        // The unnamed constructor is its class (as symbol ids say).
        if (name == null || name.lexeme == 'new') {
          add(container, null, kind, _tokens(m));
        } else {
          add(container, _name(name), 'constructor', _tokens(m));
        }
      default:
        break;
    }
  }
}

final _ident = RegExp(r'^[A-Za-z_$][\w$]*$');

/// A declared name that a symbol id can carry, or null (operators).
String? _name(Token? token) {
  final name = token?.lexeme;
  return name != null && _ident.hasMatch(name) ? name : null;
}

/// The file's library URI: `lib/pages/view.dart` in `my_app` →
/// `package:my_app/pages/view.dart`.
Uri _uri(String file, SymbolNames names) => file.startsWith('lib/')
    ? Uri(scheme: 'package', path: '${names.rootPackage}/${file.substring(4)}')
    : Uri(path: file);

/// The symbol id `declarations` gives: the file joins the package when the
/// app's libraries repeat the name.
String _symbol(Uri uri, String container, String? member, SymbolNames n) {
  var scope = n.rootPackage;
  if (n.repeated.contains('$scope#$container')) {
    scope = '$scope/${pathInPackage(uri)}';
  }
  return member == null ? '$scope#$container' : '$scope#$container.$member';
}

/// The tokens of [node]: annotations included, comments left out (the
/// scanner hangs them on the next token, so walking `next` skips them).
List<Token> _tokens(AstNode node) {
  var t = node is AnnotatedNode
      ? (node.metadata.isEmpty
            ? node.firstTokenAfterCommentAndMetadata
            : node.metadata.first.beginToken)
      : node.beginToken;
  final end = node.endToken;
  final out = <Token>[];
  while (true) {
    out.add(t);
    if (t == end || t.isEof) break;
    t = t.next!;
  }
  return out;
}

/// One variable of a declaration list: the list's keywords and type, then
/// the variable, so `final a = 1, b = 2;` gives `a` and `b` their own.
List<Token> _variableTokens(
  AnnotatedNode d,
  VariableDeclarationList list,
  VariableDeclaration v,
) {
  final all = _tokens(d);
  final start = all.indexOf(list.variables.first.beginToken);
  return [...all.take(start < 0 ? 0 : start), ..._tokens(v)];
}

/// SHA-256 of the lexemes joined by one space, first 16 hex. A comma right
/// before a closing bracket is left out: `dart format` adds and removes it.
String _hash(List<Token> tokens) {
  final words = <String>[];
  for (var i = 0; i < tokens.length; i++) {
    final t = tokens[i];
    if (t.type == TokenType.COMMA && i + 1 < tokens.length) {
      final next = tokens[i + 1].type;
      if (next == TokenType.CLOSE_PAREN ||
          next == TokenType.CLOSE_SQUARE_BRACKET ||
          next == TokenType.CLOSE_CURLY_BRACKET ||
          next == TokenType.GT) {
        continue;
      }
    }
    words.add(t.lexeme);
  }
  return sha256
      .convert(utf8.encode(words.join(' ')))
      .toString()
      .substring(0, 16);
}
