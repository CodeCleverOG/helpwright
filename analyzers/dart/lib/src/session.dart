/// One analysis of one app root: files, resolved libraries, declarations.
library;

import 'dart:io';

import 'package:analyzer/dart/analysis/analysis_context.dart';
import 'package:analyzer/dart/analysis/analysis_context_collection.dart';
import 'package:analyzer/dart/analysis/results.dart';
import 'package:analyzer/dart/ast/ast.dart';
import 'package:analyzer/dart/ast/visitor.dart';
import 'package:analyzer/dart/constant/value.dart';
import 'package:analyzer/dart/element/element.dart';
import 'package:analyzer/diagnostic/diagnostic.dart' as analyzer;
import 'package:path/path.dart' as p;

import 'glob.dart';
import 'ncm.dart';
import 'rpc_error.dart';
import 'strings.dart';
import 'symbols.dart';

/// Folders under `lib/` that are never app code.
bool _skipDir(String name) => name.startsWith('.') || name == 'build';

final class AnalysisSessionState {
  AnalysisSessionState._(
    this.root,
    this.rootPackage,
    this._context,
    this._exclude,
  );

  /// Absolute, normalized app root.
  final String root;
  final String rootPackage;
  final AnalysisContext _context;
  final List<Glob> _exclude;

  final _libraries = <String, ResolvedLibraryResult>{};
  List<String>? _files;

  static Future<AnalysisSessionState> open({
    required String root,
    required String? sdkPath,
    required List<String> exclude,
  }) async {
    final abs = p.normalize(p.absolute(root));
    final pubspec = File(p.join(abs, 'pubspec.yaml'));
    if (!pubspec.existsSync()) {
      throw RpcError.invalidParams('No pubspec.yaml in the root: $abs');
    }
    if (sdkPath != null && !Directory(sdkPath).existsSync()) {
      throw RpcError.invalidParams('The SDK folder does not exist: $sdkPath');
    }
    final name = RegExp(
      r'^name:\s*([A-Za-z_]\w*)\s*$',
      multiLine: true,
    ).firstMatch(pubspec.readAsStringSync())?.group(1);
    if (name == null) {
      throw RpcError.invalidParams('pubspec.yaml has no valid name: $abs');
    }
    final collection = AnalysisContextCollection(
      includedPaths: [abs],
      sdkPath: sdkPath == null ? null : p.normalize(p.absolute(sdkPath)),
    );
    return AnalysisSessionState._(abs, name, collection.contextFor(abs), [
      for (final g in exclude) Glob(g),
    ]);
  }

  /// Dart SDK version the analysis uses (read from the SDK folder).
  String get dartVersion {
    final sdk = _context.sdkRoot?.path;
    final version = sdk == null ? null : File(p.join(sdk, 'version'));
    if (version != null && version.existsSync()) {
      return version.readAsStringSync().trim();
    }
    return Platform.version.split(' ').first;
  }

  // ── paths ───────────────────────────────────────────────────────────────

  /// A path relative to the root, or a `package:`/`dart:` URI outside it.
  String filePathOf(String absPath, Uri uri) {
    if (p.isWithin(root, absPath)) {
      return p.posix.joinAll(p.split(p.relative(absPath, from: root)));
    }
    return uri.toString();
  }

  String _absolute(String relative) {
    if (relative.isEmpty ||
        p.posix.isAbsolute(relative) ||
        relative.contains(r'\') ||
        relative.split('/').any((s) => s == '..' || s == '.' || s.isEmpty)) {
      throw RpcError.invalidParams('Expected a relative path: $relative');
    }
    return p.joinAll([root, ...relative.split('/')]);
  }

  // ── files ───────────────────────────────────────────────────────────────

  /// The app's own Dart files under `lib/`, minus excluded paths and nested
  /// packages, sorted.
  List<String> get files => _files ??= _listFiles();

  List<String> _listFiles() {
    final out = <String>[];
    void walk(Directory dir) {
      if (!dir.existsSync()) return;
      final entries = dir.listSync(followLinks: false)
        ..sort((a, b) => a.path.compareTo(b.path));
      if (dir.path != p.join(root, 'lib') &&
          entries.any(
            (e) => e is File && p.basename(e.path) == 'pubspec.yaml',
          )) {
        return;
      }
      for (final e in entries) {
        final rel = p.posix.joinAll(p.split(p.relative(e.path, from: root)));
        if (isExcluded(rel, _exclude)) continue;
        if (e is Directory && !_skipDir(p.basename(e.path))) walk(e);
        if (e is File && e.path.endsWith('.dart')) out.add(rel);
      }
    }

    walk(Directory(p.join(root, 'lib')));
    return out..sort();
  }

  void _checkKnown(String file) {
    _absolute(file); // rejects paths that aren't relative first
    if (!files.contains(file)) {
      throw RpcError(
        RpcError.unknownFile,
        'Not an analyzed file of this app: $file',
      );
    }
  }

  // ── resolution ──────────────────────────────────────────────────────────

  /// The resolved library containing [absPath] (cached per library).
  Future<ResolvedLibraryResult> libraryContaining(String absPath) async {
    final cached = _libraries[absPath];
    if (cached != null) return cached;
    final result = await _context.currentSession.getResolvedLibraryContaining(
      absPath,
    );
    if (result is! ResolvedLibraryResult) {
      throw RpcError.internal('Could not resolve $absPath ($result)');
    }
    for (final unit in result.units) {
      _libraries[unit.path] = result;
    }
    return result;
  }

  Set<Element>? _written;
  Map<Element, List<Expression>>? _reads;

  /// Where the app's variables are read. Built once, for `strings`.
  Future<Map<Element, List<Expression>>> reads() async {
    if (_reads case final reads?) return reads;
    final finder = ReadIndex();
    for (final file in files) {
      (await unit(_absolute(file))).unit.accept(finder);
    }
    return _reads = finder.reads;
  }

  /// Variables and fields that some app file assigns to
  /// (`Registry.measuring = true`, `count++`, `controller.items = …`), or a
  /// constructor sets (`this.items`, `: items = …`). One pass over the app's
  /// files, on first use.
  Future<Set<Element>> writtenVariables() async {
    if (_written case final written?) return written;
    final finder = _VariableWrites();
    for (final file in files) {
      (await unit(_absolute(file))).unit.accept(finder);
    }
    return _written = finder.written;
  }

  Future<ResolvedUnitResult> unit(String absPath) async {
    final library = await libraryContaining(absPath);
    return library.units.firstWhere((u) => u.path == absPath);
  }

  /// The element a handle points to.
  Future<Element> elementOf(String handle) async {
    final name = parseName(handle);
    if (name == null) {
      throw RpcError(RpcError.unknownDecl, 'Malformed handle: $handle');
    }
    final result = await _context.currentSession.getLibraryByUri(name.scope);
    final library = result is LibraryElementResult ? result.element : null;
    var element = library == null ? null : topLevel(library, name.container);
    if (element != null && name.member != null) {
      element = memberOf(element, name.member!);
    }
    if (element == null) {
      throw RpcError(RpcError.unknownDecl, 'No declaration for $handle');
    }
    return element;
  }

  /// The element a symbol id names: a declaration in a library of the
  /// symbol's package that the app's code can reach. Null when there is none,
  /// or when several declarations share the symbol (private names).
  Future<Element?> elementOfSymbol(String symbol) async {
    final name = parseName(symbol);
    if (name == null) return null;
    final index = await _symbolIndex();
    final candidates = index['${name.scope}#${name.container}'];
    if (candidates == null || candidates.length != 1) return null;
    final element = candidates.single;
    return name.member == null ? element : memberOf(element, name.member!);
  }

  Map<String, List<Element>>? _index;

  /// Top-level declarations of every library the app reaches, by symbol id.
  Future<Map<String, List<Element>>> _symbolIndex() async {
    if (_index case final index?) return index;
    final index = <String, List<Element>>{};
    for (final library in await _reachable()) {
      for (final e in library.children) {
        // Implied declarations (a variable's getter) are their declaration.
        if (!isDeclared(e)) continue;
        final symbol = symbolOf(e, names);
        if (symbol != null) (index[symbol] ??= []).add(e);
      }
    }
    return _index = index;
  }

  List<LibraryElement>? _libs;

  /// Every library the app's files reach through imports and exports, in a
  /// fixed order (the app's files first). A file that doesn't resolve (an
  /// orphan part) adds nothing.
  Future<List<LibraryElement>> _reachable() async {
    if (_libs case final libs?) return libs;
    final out = <LibraryElement>[];
    final seen = <Uri>{};
    void visit(LibraryElement library) {
      if (!seen.add(library.uri)) return;
      out.add(library);
      for (final fragment in library.fragments) {
        for (final i in fragment.libraryImports) {
          if (i.importedLibrary case final l?) visit(l);
        }
        for (final x in fragment.libraryExports) {
          if (x.exportedLibrary case final l?) visit(l);
        }
      }
    }

    for (final file in files) {
      try {
        visit((await libraryContaining(_absolute(file))).element);
      } on RpcError {
        continue;
      }
    }
    return _libs = out;
  }

  SymbolNames? _names;

  /// The rules for symbol ids in this app. [loadNames] must run first.
  SymbolNames get names =>
      _names ?? (throw StateError('Symbol names are not loaded yet.'));

  /// Finds the names that more than one library of one package declares
  ///, once, before anything hands out a symbol id.
  Future<void> loadNames() async {
    if (_names != null) return;
    _names = SymbolNames(
      rootPackage,
      repeatedNames(await _reachable(), rootPackage),
    );
  }

  /// The AST declaration of [element] (class, method, function, variable), or
  /// null when it has no source (synthetic, or SDK summaries).
  Future<AstNode?> declarationOf(Element element) async {
    final fragment = element.nonSynthetic.firstFragment;
    final path = fragment.libraryFragment?.source.fullName;
    if (path == null) return null;
    final ResolvedUnitResult u;
    try {
      u = await unit(path);
    } on RpcError {
      return null;
    }
    return findDeclaration(u.unit, fragment.offset);
  }

  // ── declarations ────────────────────────────────────────────────────────

  /// Where [e] is declared: its name's line.
  Span spanOf(Element e) {
    final fragment = e.baseElement.nonSynthetic.firstFragment;
    final source = fragment.libraryFragment!.source;
    final line = fragment.libraryFragment!.lineInfo
        .getLocation(fragment.nameOffset ?? fragment.offset)
        .lineNumber;
    return Span(filePathOf(source.fullName, source.uri), line);
  }

  DeclInfo declarationJson(Element e, {Json? initial}) {
    e = e.baseElement;
    return DeclInfo(
      initial: initial,
      decl: handleOf(e)!,
      symbol: symbolOf(e, names)!,
      kind: _kindOf(e),
      supertypes: e is InterfaceElement
          ? ({
              for (final t in e.allSupertypes) ?symbolOf(t.element, names),
            }.toList()..sort())
          : const [],
      annotations: annotationsOf(e),
      params: paramsOf(switch (e) {
        InterfaceElement(:final constructors) =>
          constructors.where((c) => c.name == 'new').firstOrNull,
        ExecutableElement() => e,
        _ => null,
      }),
      abstract: e is ExecutableElement && e.isAbstract,
      span: spanOf(e),
    );
  }

  /// The parameters of [e] in declaration order: positional ones with their
  /// index, the field a `this.x` parameter sets, and the value a call that
  /// leaves an optional one out gets (Dart's implicit `null` included).
  List<Json> paramsOf(ExecutableElement? e) {
    if (e == null) return const [];
    var index = 0;
    return [
      for (final p in e.formalParameters)
        {
          'name': p.name ?? '_',
          if (p.isPositional) 'index': index++,
          if (p case FieldFormalParameterElement(:final field?))
            'field': ?symbolOf(field, names),
          if (p.hasDefaultValue)
            'default': ?_constant(p.computeConstantValue())
          // An optional parameter with no default is `null` when left out.
          else if (p.isOptional)
            'default': {'t': 'literal', 'value': null},
        },
    ];
  }

  /// A constant's value as a JSON literal (string, number, bool), or null.
  static Json? _constant(DartObject? o) {
    if (o == null) return null;
    if (o.isNull) return {'t': 'literal', 'value': null};
    final v =
        o.toStringValue() ??
        o.toBoolValue() ??
        o.toIntValue() ??
        o.toDoubleValue();
    if (v is double && !v.isFinite) return null;
    return v == null ? null : {'t': 'literal', 'value': v};
  }

  /// Symbols of the annotations on [e], in source order: a constructor's
  /// class (`@RoutePage()` → `auto_route#RoutePage`) or a constant
  /// (`@immutable` → `meta#immutable`).
  List<String> annotationsOf(Element e) => [
    for (final a in e.nonSynthetic.firstFragment.metadata.annotations)
      ?switch (a.element) {
        final ConstructorElement c => symbolOf(c.enclosingElement, names),
        final GetterElement g => symbolOf(g.variable, names),
        final other => symbolOf(other, names),
      },
  ];

  static String _kindOf(Element e) => switch (e) {
    MixinElement() => 'mixin',
    EnumElement() => 'enum',
    ExtensionElement() => 'extension',
    InterfaceElement() => 'class', // classes, extension types
    TopLevelFunctionElement() => 'function',
    ConstructorElement() => 'constructor',
    MethodElement() => 'method',
    GetterElement() || SetterElement() => 'getter',
    FieldElement() => 'field',
    _ => 'variable',
  };

  Future<List<DeclInfo>> declarations(String file) async {
    _checkKnown(file);
    final u = await unit(_absolute(file));
    final out = <DeclInfo>[];
    for (final d in u.unit.declarations) {
      final elements = <Element?>[
        ...switch (d) {
          TopLevelVariableDeclaration(:final variables) => [
            for (final v in variables.variables) v.declaredFragment?.element,
          ],
          _ => [d.declaredFragment?.element],
        },
      ];
      final initial = <Element, Json>{};
      void noteInitial(VariableDeclaration v) {
        final e = v.declaredFragment?.element;
        final value = initialOf(v);
        if (e != null && value != null) initial[e] = value;
      }

      if (d case TopLevelVariableDeclaration(:final variables)) {
        for (final v in variables.variables) {
          noteInitial(v);
        }
      }
      final members = switch (d) {
        ClassDeclaration(:final body) => body.members,
        MixinDeclaration(:final body) => body.members,
        ExtensionDeclaration(:final body) => body.members,
        ExtensionTypeDeclaration(:final body) => body.members,
        EnumDeclaration(:final body) => body.members,
        _ => const <ClassMember>[],
      };
      // Members follow their container, so every line of code has an
      // innermost declaration: the last one that starts at or before it.
      for (final m in members) {
        if (m case FieldDeclaration(:final fields)) {
          for (final v in fields.variables) {
            noteInitial(v);
          }
        }
        elements.addAll(switch (m) {
          FieldDeclaration(:final fields) => [
            for (final v in fields.variables) v.declaredFragment?.element,
          ],
          _ => [m.declaredFragment?.element],
        });
      }
      for (final e in elements) {
        // Type aliases declare no code of their own: their target does.
        if (e is TypeAliasElement) continue;
        // The unnamed constructor has its class's handle and symbol: the
        // class stands for it.
        if (e is ConstructorElement && e.name == 'new') continue;
        if (e != null && handleOf(e) != null && symbolOf(e, names) != null) {
          out.add(declarationJson(e, initial: initial[e]));
        }
      }
    }
    return out;
  }

  /// A variable's starting value, when its declaration writes a literal (or
  /// nothing, for one that may be null): what it holds before any code sets
  /// it (`bool _open = false`, `Item? _picked`).
  static Json? initialOf(VariableDeclaration v) {
    final list = v.parent;
    final type = list is VariableDeclarationList ? list.type : null;
    return switch (v.initializer) {
      null => type?.question != null ? {'t': 'literal', 'value': null} : null,
      final BooleanLiteral b => {'t': 'literal', 'value': b.value},
      final IntegerLiteral i when i.value != null => {
        't': 'literal',
        'value': i.value,
      },
      final DoubleLiteral x => {'t': 'literal', 'value': x.value},
      final SimpleStringLiteral t => {'t': 'literal', 'value': t.value},
      NullLiteral() => {'t': 'literal', 'value': null},
      _ => null,
    };
  }

  // ── diagnostics ─────────────────────────────────────────────────────────

  Future<List<Json>> diagnostics(List<String>? only) async {
    final targets = only ?? files;
    for (final f in targets) {
      _checkKnown(f);
    }
    final out = <(String, int, String, Json)>[];
    for (final file in targets) {
      final result = await _context.currentSession.getErrors(_absolute(file));
      if (result is! ErrorsResult) continue;
      for (final d in result.diagnostics) {
        final line = result.lineInfo.getLocation(d.offset).lineNumber;
        final code = d.diagnosticCode.lowerCaseName;
        out.add((file, line, code, _diagnosticJson(file, line, d)));
      }
    }
    out.sort((a, b) {
      final byFile = a.$1.compareTo(b.$1);
      if (byFile != 0) return byFile;
      final byLine = a.$2.compareTo(b.$2);
      return byLine != 0 ? byLine : a.$3.compareTo(b.$3);
    });
    return [for (final d in out) d.$4];
  }

  static Json _diagnosticJson(String file, int line, analyzer.Diagnostic d) {
    final severity = switch (d.severity) {
      analyzer.Severity.error => 'error',
      analyzer.Severity.warning => 'warning',
      analyzer.Severity.info => 'info',
    };
    final message = d.message.trim();
    return {
      'file': file,
      'line': line,
      'severity': severity,
      'code': d.diagnosticCode.lowerCaseName,
      'message': message.isEmpty ? d.diagnosticCode.lowerCaseName : message,
    };
  }
}

/// A declaration as the protocol returns it.
final class DeclInfo {
  const DeclInfo({
    required this.decl,
    required this.symbol,
    required this.kind,
    required this.supertypes,
    this.annotations = const [],
    this.params = const [],
    this.abstract = false,
    this.initial,
    required this.span,
  });
  final String decl;
  final String symbol;
  final String kind;
  final List<String> supertypes;
  final List<String> annotations;
  final List<Json> params;

  /// A method or getter declared without a body (an interface's member, such
  /// as fpdart's `Either.fold`): which body runs is known only at runtime.
  final bool abstract;

  /// A field's or variable's starting value, when its declaration writes a
  /// literal or nothing (`bool _open = false`, `Item? _picked`).
  final Json? initial;
  final Span span;

  Json toJson() => {
    'decl': decl,
    'symbol': symbol,
    'kind': kind,
    'supertypes': supertypes,
    if (annotations.isNotEmpty) 'annotations': annotations,
    if (params.isNotEmpty) 'params': params,
    if (abstract) 'abstract': true,
    'initial': ?initial,
    'span': span.toJson(),
  };
}

/// The innermost declaration node in [unit] that starts at the fragment
/// [offset] (a class, member, function or variable).
AstNode? findDeclaration(CompilationUnit unit, int offset) {
  AstNode? found;
  void visit(AstNode node) {
    if (node.offset > offset || node.end < offset) return;
    final fragment = switch (node) {
      final ClassDeclaration d => d.declaredFragment,
      final MixinDeclaration d => d.declaredFragment,
      final EnumDeclaration d => d.declaredFragment,
      final ExtensionDeclaration d => d.declaredFragment,
      final ExtensionTypeDeclaration d => d.declaredFragment,
      final FunctionDeclaration d => d.declaredFragment,
      final MethodDeclaration d => d.declaredFragment,
      final ConstructorDeclaration d => d.declaredFragment,
      final VariableDeclaration d => d.declaredFragment,
      _ => null,
    };
    if (fragment != null && fragment.offset == offset) found = node;
    for (final child in node.childEntities) {
      if (child is AstNode) visit(child);
    }
  }

  visit(unit);
  return found;
}

/// Collects the top-level and static variables written by assignments and
/// `++`/`--`.
final class _VariableWrites extends RecursiveAstVisitor<void> {
  final written = <Element>{};

  void _add(Element? element) {
    final variable = element is SetterElement ? element.variable : element;
    if (variable is TopLevelVariableElement || variable is FieldElement) {
      written.add(variable!.baseElement);
    }
  }

  @override
  void visitFieldFormalParameter(FieldFormalParameter node) {
    final p = node.declaredFragment?.element;
    if (p is FieldFormalParameterElement) _add(p.field);
    super.visitFieldFormalParameter(node);
  }

  @override
  void visitConstructorFieldInitializer(ConstructorFieldInitializer node) {
    _add(node.fieldName.element);
    super.visitConstructorFieldInitializer(node);
  }

  @override
  void visitAssignmentExpression(AssignmentExpression node) {
    _add(node.writeElement);
    super.visitAssignmentExpression(node);
  }

  @override
  void visitPrefixExpression(PrefixExpression node) {
    _add(node.writeElement);
    super.visitPrefixExpression(node);
  }

  @override
  void visitPostfixExpression(PostfixExpression node) {
    _add(node.writeElement);
    super.visitPostfixExpression(node);
  }
}
