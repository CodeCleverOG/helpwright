/// The Code Query API methods (packages/core/src/schemas/protocol.ts).
library;

import 'dart:convert';
import 'dart:io';

import 'package:analyzer/dart/ast/ast.dart' hide Literal;
import 'package:analyzer/dart/element/element.dart';
import 'package:path/path.dart' as p;

import 'calls.dart';
import 'fingerprints.dart';
import 'ncm.dart';
import 'normalizer.dart';
import 'rpc_error.dart';
import 'session.dart';
import 'strings.dart';
import 'symbols.dart';

const protocolVersion = 0;

typedef Params = Map<String, Object?>;

final class Api {
  Api(this.helperVersion);
  final String helperVersion;

  AnalysisSessionState? _session;
  final _closures = <String, SeenClosure>{};
  final _normalizers = <String, Normalizer>{};

  static const _symbolMethods = {
    'declarations',
    'uiTree',
    'resolve',
    'typeOf',
    'isSubtype',
    'constValue',
    'calls',
    'strings',
    'fingerprints',
  };

  AnalysisSessionState get _s =>
      _session ??
      (throw RpcError(RpcError.notInitialized, 'Call initialize first.'));

  /// Runs one method. Throws [RpcError] for bad requests.
  Future<Object?> call(String method, Params params) async {
    // Every method that hands out symbol ids needs the repeated names first.
    if (_symbolMethods.contains(method)) await _s.loadNames();
    switch (method) {
      case 'initialize':
        return _initialize(params);
      case 'shutdown':
        _keys(params, const {});
        return null;
      case 'files':
        _keys(params, const {});
        return {'files': _s.files};
      case 'declarations':
        _keys(params, const {'file'});
        final decls = await _s.declarations(_string(params, 'file'));
        return {
          'declarations': [for (final d in decls) d.toJson()],
        };
      case 'diagnostics':
        _keys(params, const {'files'});
        final files = params.containsKey('files')
            ? _strings(params, 'files')
            : null;
        return {'diagnostics': await _s.diagnostics(files)};
      case 'uiTree':
        _keys(params, const {'decl'});
        final element = await _s.elementOf(_string(params, 'decl'));
        final n = await _normalizerFor(element);
        return {'tree': n?.uiOf(element)?.toJson()};
      case 'resolve':
        return _resolve(params);
      case 'typeOf':
        _keys(params, const {'decl'});
        return {'type': _typeOf(await _s.elementOf(_string(params, 'decl')))};
      case 'isSubtype':
        _keys(params, const {'type', 'of'});
        final type = await _s.elementOfSymbol(_string(params, 'type'));
        final of = await _s.elementOfSymbol(_string(params, 'of'));
        return {
          'subtype':
              type is InterfaceElement &&
              of is InterfaceElement &&
              (type == of ||
                  type.allSupertypes.any((t) => t.element.baseElement == of)),
        };
      case 'constValue':
        _keys(params, const {'decl'});
        final element = await _s.elementOf(_string(params, 'decl'));
        return {'value': (await _constValue(element)).toJson()};
      case 'calls':
        _keys(params, const {'closure'});
        final calls = await _calls(_string(params, 'closure'));
        return {
          'calls': [for (final c in calls) c.toJson()],
        };
      case 'strings':
        _keys(params, const {'decl'});
        final uses = await _stringUses(_string(params, 'decl'));
        return {
          'strings': [for (final u in uses) u.toJson()],
        };
      case 'fingerprints':
        _keys(params, const {'files'});
        return {
          'files': [
            for (final (file, content) in _fileContents(params))
              fingerprintFile(file, content, _s.names),
          ],
        };
      default:
        throw RpcError(RpcError.methodNotFound, 'Unknown method: $method');
    }
  }

  Future<Object?> _initialize(Params params) async {
    _keys(params, const {'protocol_version', 'root', 'sdk_path', 'exclude'});
    if (_session != null) {
      throw RpcError(RpcError.invalidRequest, 'Already initialized.');
    }
    if (params['protocol_version'] != protocolVersion) {
      throw RpcError.invalidParams(
        'Unsupported protocol_version ${params['protocol_version']} '
        '(this helper speaks $protocolVersion).',
      );
    }
    final sdk = params['sdk_path'];
    if (sdk is! String? || !params.containsKey('sdk_path')) {
      throw RpcError.invalidParams('sdk_path must be a string or null.');
    }
    final s = _session = await AnalysisSessionState.open(
      root: _string(params, 'root'),
      sdkPath: sdk,
      exclude: _strings(params, 'exclude'),
    );
    return {
      'protocol_version': protocolVersion,
      'analyzer': {'name': 'helpwright_dart_helper', 'version': helperVersion},
      'toolchain': {'dart': s.dartVersion, ...?_flutterVersion(sdk)},
    };
  }

  /// The Flutter version, when [dartSdk] is Flutter's `bin/cache/dart-sdk`.
  static Map<String, String>? _flutterVersion(String? dartSdk) {
    if (dartSdk == null) return null;
    final file = File(p.join(p.dirname(dartSdk), 'flutter.version.json'));
    if (!file.existsSync()) return null;
    try {
      final version =
          (jsonDecode(file.readAsStringSync()) as Map)['frameworkVersion'];
      return version is String && version.isNotEmpty
          ? {'flutter': version}
          : null;
    } on FormatException {
      return null;
    }
  }

  Future<Object?> _resolve(Params params) async {
    final Element? element;
    if (params.containsKey('decl')) {
      _keys(params, const {'decl'});
      try {
        element = await _s.elementOf(_string(params, 'decl'));
      } on RpcError catch (e) {
        if (e.code != RpcError.unknownDecl) rethrow;
        return {'declaration': null};
      }
    } else {
      _keys(params, const {'symbol'});
      element = await _s.elementOfSymbol(_string(params, 'symbol'));
    }
    final ok =
        element != null &&
        handleOf(element) != null &&
        symbolOf(element, _s.names) != null;
    if (!ok) return {'declaration': null};
    final node = await _s.declarationOf(element);
    final initial = node is VariableDeclaration
        ? AnalysisSessionState.initialOf(node)
        : null;
    return {
      'declaration': _s.declarationJson(element, initial: initial).toJson(),
    };
  }

  String? _typeOf(Element e) {
    final pkg = _s.names;
    return switch (e) {
      InterfaceElement() => symbolOf(e, pkg),
      ConstructorElement(:final enclosingElement) => symbolOf(
        enclosingElement,
        pkg,
      ),
      VariableElement(:final type) => typeSymbol(type, pkg),
      ExecutableElement(:final returnType) => typeSymbol(returnType, pkg),
      _ => null,
    };
  }

  Future<Normalizer?> _normalizerFor(Element element) async {
    final path =
        element.nonSynthetic.firstFragment.libraryFragment?.source.fullName;
    if (path == null) return null;
    final library = await _s.libraryContaining(path);
    final key = library.units.first.path;
    return _normalizers[key] ??= Normalizer(_s, library, _closures);
  }

  Future<Ncm> _constValue(Element element) async {
    final pkg = _s.names;
    final variable = element is GetterElement && element.isOriginVariable
        ? element.variable
        : element;
    final container = variable.enclosingElement;
    final name = container is InstanceElement
        ? '${container.name}.${variable.name}'
        : variable.name ?? '?';
    final fallback = Expr(
      name,
      symbol: symbolOf(variable, pkg),
      decl: handleOf(variable),
      type: _typeOf(variable),
    );
    final n = await _normalizerFor(variable);
    if (n == null) return fallback;
    if (variable is VariableElement) {
      if (variable.isConst) return n.constOf(variable, name);
      // A variable that never changes has its initializer as its value: a final
      // one (also an instance field: `late final routes = [...]`), a global no
      // app file assigns to (generated `static PageInfo page`), or a field of
      // the app's own that no app code sets (`List items = [...]`).
      final isGlobal = variable.isStatic || container is LibraryElement;
      final own = switch (symbolOf(variable, pkg)) {
        final s? => symbolPackage(s) == pkg.rootPackage,
        null => false,
      };
      if (!isGlobal && !variable.isFinal && !own) return fallback;
      if (!variable.isFinal &&
          (await _s.writtenVariables()).contains(variable.baseElement)) {
        return fallback;
      }
      final declaration = await _s.declarationOf(variable);
      final init = declaration is VariableDeclaration
          ? declaration.initializer
          : null;
      final symbol = symbolOf(variable, pkg);
      if (init == null || symbol == null) return fallback;
      return Const(symbol, n.value(init, Env.empty), _s.spanOf(variable));
    }
    if (variable is GetterElement) {
      final declaration = await _s.declarationOf(variable);
      if (declaration is MethodDeclaration ||
          declaration is FunctionDeclaration) {
        final body = declaration is MethodDeclaration
            ? declaration.body
            : (declaration as FunctionDeclaration).functionExpression.body;
        return n.result(body, Env.empty) ?? fallback;
      }
    }
    return fallback;
  }

  Future<List<StringUse>> _stringUses(String handle) async {
    final AstNode? node;
    final Normalizer? normalizer;
    if (_closures[handle] case final seen?) {
      node = seen.node;
      normalizer = seen.by;
    } else if (handle.startsWith('closure:')) {
      node = await _closureAt(handle);
      normalizer = node == null ? null : await _normalizerForNode(node);
    } else {
      final element = await _s.elementOf(handle);
      node = await _s.declarationOf(element);
      normalizer = await _normalizerFor(element);
    }
    if (node == null || normalizer == null) {
      throw RpcError(RpcError.unknownDecl, 'No declaration for $handle');
    }
    return StringUses(normalizer, await _s.reads(), _s.names).collect(node);
  }

  Future<List<Call>> _calls(String handle) async {
    if (_closures[handle] case final seen?) {
      return (CallWalker(
        seen.by,
      )..body(seen.node.body, seen.env.forCalls())).calls;
    }
    if (handle.startsWith('closure:')) {
      final node = await _closureAt(handle);
      final n = node == null ? null : await _normalizerForNode(node);
      if (node == null || n == null) {
        throw RpcError(RpcError.unknownDecl, 'No closure for $handle');
      }
      return (CallWalker(n)..body(node.body, Env.calls)).calls;
    }
    final element = await _s.elementOf(handle);
    final declaration = await _s.declarationOf(element);
    // A class: what creating one does (its constructors, in source order).
    if (declaration is ClassDeclaration) {
      final n = await _normalizerFor(element);
      final walker = CallWalker(n!);
      for (final member in declaration.body.members) {
        if (member is ConstructorDeclaration) {
          walker.constructor(member, Env.calls);
        }
      }
      return walker.calls;
    }
    // A named constructor: what creating one with it does.
    if (declaration is ConstructorDeclaration) {
      final n = await _normalizerFor(element);
      return (CallWalker(n!)..constructor(declaration, Env.calls)).calls;
    }
    final body = switch (declaration) {
      MethodDeclaration(:final body) => body,
      FunctionDeclaration(:final functionExpression) => functionExpression.body,
      _ => null,
    };
    final n = await _normalizerFor(element);
    if (body == null || n == null) {
      throw RpcError(RpcError.unknownDecl, 'No function body for $handle');
    }
    return (CallWalker(n)..body(body, Env.calls)).calls;
  }

  /// A closure by position (`closure:<file>:<line>:<column>`), for handles
  /// that this session hasn't handed out.
  Future<FunctionExpression?> _closureAt(String handle) async {
    final m = RegExp(r'^closure:(.+):(\d+):(\d+)$').firstMatch(handle);
    if (m == null) return null;
    final file = m.group(1)!;
    if (!_s.files.contains(file)) return null;
    final unit = await _s.unit(p.joinAll([_s.root, ...file.split('/')]));
    final line = int.parse(m.group(2)!), column = int.parse(m.group(3)!);
    if (line < 1 || line > unit.lineInfo.lineCount) return null;
    final offset = unit.lineInfo.getOffsetOfLine(line - 1) + column - 1;
    FunctionExpression? found;
    void visit(AstNode node) {
      if (found != null || node.offset > offset || node.end < offset) return;
      if (node is FunctionExpression && node.offset == offset) {
        found = node;
        return;
      }
      for (final child in node.childEntities) {
        if (child is AstNode) visit(child);
      }
    }

    visit(unit.unit);
    return found;
  }

  Future<Normalizer?> _normalizerForNode(AstNode node) async {
    final root = node.root;
    final source = root is CompilationUnit
        ? root.declaredFragment?.source
        : null;
    if (source == null) return null;
    final library = await _s.libraryContaining(source.fullName);
    return _normalizers[library.units.first.path] ??= Normalizer(
      _s,
      library,
      _closures,
    );
  }

  // ── params ──────────────────────────────────────────────────────────────

  static void _keys(Params params, Set<String> allowed) {
    final extra = params.keys.where((k) => !allowed.contains(k)).toList()
      ..sort();
    if (extra.isNotEmpty) {
      throw RpcError.invalidParams('Unknown params: ${extra.join(', ')}');
    }
  }

  static String _string(Params params, String key) {
    final v = params[key];
    if (v is! String || v.isEmpty) {
      throw RpcError.invalidParams('"$key" must be a non-empty string.');
    }
    return v;
  }

  /// `files: [{file, content}]`: paths relative to the root, any content.
  static List<(String, String)> _fileContents(Params params) {
    final v = params['files'];
    const bad = '"files" must be a list of {"file", "content"} objects.';
    if (v is! List) throw RpcError.invalidParams(bad);
    return [
      for (final f in v)
        if (f case {
          'file': final String file,
          'content': final String content,
        } when f.length == 2 && file.isNotEmpty)
          (file, content)
        else
          throw RpcError.invalidParams(bad),
    ];
  }

  static List<String> _strings(Params params, String key) {
    final v = params[key];
    if (v is! List || v.any((s) => s is! String || s.isEmpty)) {
      throw RpcError.invalidParams(
        '"$key" must be a list of non-empty strings.',
      );
    }
    return v.cast<String>();
  }
}
