/// Symbol ids and declaration handles.
///
/// - A **symbol id** names what a profile rule matches: the declaring package
///   plus the name, `flutter#ElevatedButton`, `go_router#GoRouterHelper.go`,
///   `dart:core#String`. Named constructors are members
///   (`flutter#ListView.builder`); the unnamed one is the class itself. A
///   name that two of the app's own libraries declare carries its library's
///   path in the package:
///   `my_app/pages/history/view#AppBarWidget`.
/// - A **handle** addresses one declaration inside this helper session:
///   `<library uri>#<Name>` or `<library uri>#<Container>.<member>`. Private
///   names can repeat across libraries, so handles carry the library.
library;

import 'package:analyzer/dart/element/element.dart';
import 'package:analyzer/dart/element/type.dart';

/// The name used for an extension without a name (`extension on X {}`). The
/// second one in a file is `$unnamed2`, and so on, in source order (one
/// name for two of them would make their members' handles collide).
const unnamedExtension = r'$unnamed';

/// The name of the [index]th (from 0) extension without a name in a file.
String unnamedExtensionName(int index) =>
    index == 0 ? unnamedExtension : '$unnamedExtension${index + 1}';

final _ident = RegExp(r'^[A-Za-z_$][\w$]*$');

/// The package that declares [uri]: `package:a/b.dart` → `a`,
/// `dart:core` → `dart:core`. Files outside any package belong to [rootPackage].
String packageOf(Uri uri, String rootPackage) {
  if (uri.isScheme('package') && uri.pathSegments.isNotEmpty) {
    return uri.pathSegments.first;
  }
  if (uri.isScheme('dart') && uri.pathSegments.isNotEmpty) {
    return 'dart:${uri.pathSegments.first}';
  }
  return rootPackage;
}

/// What a symbol id needs besides its declaration: the app's package, and
/// the top-level names (`<package>#<Name>`) that more than one of the app's
/// libraries declares.
final class SymbolNames {
  const SymbolNames(this.rootPackage, [this.repeated = const {}]);

  final String rootPackage;
  final Set<String> repeated;
}

/// The top-level names more than one of the app's own [libraries] declares:
/// `my_app#_Card` when two files each declare a `_Card`. Only the app's
/// package: profiles name the SDK's and packages' symbols, and those keep
/// their ids even where a package repeats a name (Flutter declares
/// `defaultTargetPlatform` in two libraries).
Set<String> repeatedNames(
  Iterable<LibraryElement> libraries,
  String rootPackage,
) {
  final where = <String, Set<Uri>>{};
  for (final library in libraries) {
    if (packageOf(library.uri, rootPackage) != rootPackage) continue;
    for (final e in library.children) {
      final name = _nameOf(e);
      if (name != null) (where['$rootPackage#$name'] ??= {}).add(library.uri);
    }
  }
  return {
    for (final MapEntry(:key, :value) in where.entries)
      if (value.length > 1) key,
  };
}

/// The package of a symbol id: `my_app/pages/view#X` → `my_app`.
String symbolPackage(String symbol) {
  final hash = symbol.indexOf('#');
  final scope = hash < 0 ? symbol : symbol.substring(0, hash);
  final slash = scope.indexOf('/');
  return slash < 0 ? scope : scope.substring(0, slash);
}

/// A library's path inside its package, without `.dart` and with no `.`
/// left (a `.` separates a container from its member):
/// `package:a/pages/view.dart` → `pages/view`, `package:a/v1.2/x.dart` →
/// `v1_2/x`. A file outside `package:` URIs → its path under `lib/`.
String pathInPackage(Uri uri) {
  final segments = uri.pathSegments;
  final lib = segments.lastIndexOf('lib');
  final path = uri.isScheme('package')
      ? segments.skip(1).join('/')
      : lib < 0
      ? segments.last
      : segments.skip(lib + 1).join('/');
  final bare = path.endsWith('.dart')
      ? path.substring(0, path.length - 5)
      : path;
  return bare.replaceAll('.', '_');
}

String? _nameOf(Element e) {
  if (e is ExtensionElement && e.name == null) return _unnamedName(e);
  final name = e.name;
  if (name == null || !_ident.hasMatch(name)) return null;
  return name;
}

/// An unnamed extension's name: its place among the unnamed extensions of its
/// file, in source order.
String _unnamedName(ExtensionElement e) {
  final fragment = e.firstFragment;
  final file = fragment.libraryFragment.source.fullName;
  final library = e.library;
  final offsets = [
    for (final x in library.extensions)
      if (x.name == null &&
          x.firstFragment.libraryFragment.source.fullName == file)
        x.firstFragment.offset,
  ]..sort();
  final index = offsets.indexOf(fragment.offset);
  return unnamedExtensionName(index < 0 ? 0 : index);
}

/// `(container, member)` for a declaration, or null for locals, operators and
/// anything without a stable name. An unnamed constructor is its class.
(String, String?)? _path(Element e) {
  if (e is ConstructorElement) {
    final type = _nameOf(e.enclosingElement);
    if (type == null) return null;
    final name = e.name;
    return (type, name == null || name == 'new' || name.isEmpty ? null : name);
  }
  final enclosing = e.enclosingElement;
  if (enclosing is LibraryElement) {
    final name = _nameOf(e);
    return name == null ? null : (name, null);
  }
  if (enclosing is InstanceElement) {
    final container = _nameOf(enclosing), name = _nameOf(e);
    if (container == null || name == null) return null;
    return (container, name);
  }
  return null;
}

/// Symbol id of a declaration, or null when it has none (locals, parameters).
String? symbolOf(Element? e, SymbolNames names) {
  if (e == null) return null;
  e = e.baseElement;
  final library = e.library, path = _path(e);
  if (library == null || path == null) return null;
  final (container, member) = path;
  var scope = packageOf(library.uri, names.rootPackage);
  if (names.repeated.contains('$scope#$container')) {
    scope = '$scope/${pathInPackage(library.uri)}';
  }
  return member == null ? '$scope#$container' : '$scope#$container.$member';
}

/// Handle of a declaration, or null when it can't be addressed.
String? handleOf(Element? e) {
  if (e == null) return null;
  e = e.baseElement;
  final library = e.library, path = _path(e);
  if (library == null || path == null) return null;
  final (container, member) = path;
  return member == null
      ? '${library.uri}#$container'
      : '${library.uri}#$container.$member';
}

/// Symbol id of a type's declaration (`List<int>` → `dart:core#List`), or null
/// for `dynamic`, `void`, function and record types.
String? typeSymbol(DartType? type, SymbolNames names) => switch (type) {
  InterfaceType(:final element) => symbolOf(element, names),
  TypeParameterType(:final bound) => typeSymbol(bound, names),
  _ => null,
};

/// A parsed handle or symbol id: `<library, package or package/path>#<container>[.member]`.
typedef ParsedName = ({String scope, String container, String? member});

ParsedName? parseName(String text) {
  final hash = text.lastIndexOf('#');
  if (hash <= 0 || hash == text.length - 1) return null;
  final path = text.substring(hash + 1).split('.');
  if (path.length > 2 || path.any((p) => !_ident.hasMatch(p))) return null;
  return (
    scope: text.substring(0, hash),
    container: path.first,
    member: path.length == 2 ? path.last : null,
  );
}

/// Whether [e] is written in the source, not implied by another declaration
/// (a field's getter and setter, a getter's backing variable).
bool isDeclared(Element e) => switch (e) {
  PropertyInducingElement(:final isOriginDeclaration) => isOriginDeclaration,
  PropertyAccessorElement(:final isOriginDeclaration) => isOriginDeclaration,
  _ => true,
};

/// The top-level declaration [name] of [library], or null.
Element? topLevel(LibraryElement library, String name) =>
    _pick(library.children.where((e) => _nameOf(e) == name));

/// The member [name] of [container] (field, getter, method, constructor), or
/// null. `new` is the unnamed constructor.
Element? memberOf(Element container, String name) {
  for (final e in container.children) {
    if (e is ConstructorElement && e.name == name) return e;
  }
  return _pick(
    container.children.where(
      (e) => e is! ConstructorElement && _nameOf(e) == name,
    ),
  );
}

/// What the source declares wins over what it implies: a variable over its
/// getter, an explicit getter over its backing variable, a getter over a
/// setter.
Element? _pick(Iterable<Element> sameName) {
  Element? found;
  for (final e in sameName) {
    if (isDeclared(e) && e is! SetterElement) return e;
    found ??= e;
  }
  return found;
}
