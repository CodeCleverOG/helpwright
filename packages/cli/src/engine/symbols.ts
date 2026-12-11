/**
 * Symbol ids: `<package>#<Name>` or `<package>#<Container>.<member>`. A name that
 * two files of one package declare carries its file's path in the package, without `.dart`
 *: `my_app/pages/history/view#AppBarWidget`.
 *
 * Inside the engine the app's own symbols are often written without the package (`HomeScreen.build`,
 * `pages/history/view#AppBarWidget.build`): {@link shortSymbol} and {@link appSymbol} convert.
 */

/** `my_app/pages/view#Card.build` → `my_app`; `dart:core#String` → `dart:core`. */
export function symbolPackage(symbol: string): string {
  const hash = symbol.indexOf('#');
  const scope = hash < 0 ? symbol : symbol.slice(0, hash);
  const slash = scope.indexOf('/');
  return slash < 0 ? scope : scope.slice(0, slash);
}

/** Without the package: `my_app#Card.build` → `Card.build`, `my_app/a/view#Card` → `a/view#Card`. */
export function shortSymbol(symbol: string): string {
  const hash = symbol.indexOf('#');
  if (hash < 0) return symbol;
  const slash = symbol.indexOf('/');
  return slash >= 0 && slash < hash ? symbol.slice(slash + 1) : symbol.slice(hash + 1);
}

/** The app's symbol for a short one: `Card` → `my_app#Card`, `a/view#Card` → `my_app/a/view#Card`. */
export function appSymbol(pkg: string, short: string): string {
  return short.includes('#') ? `${pkg}/${short}` : `${pkg}#${short}`;
}

/** The container of a member, full or short: `my_app#Card.build` → `my_app#Card`; else itself. */
export function ownerSymbol(symbol: string): string {
  const dot = symbol.indexOf('.', symbol.indexOf('#') + 1);
  return dot < 0 ? symbol : symbol.slice(0, dot);
}

/** The declared name, without package, file or container: `my_app/a/view#Card.build` → `build`. */
export function nameOf(symbol: string): string {
  return symbol.slice(Math.max(symbol.lastIndexOf('.'), symbol.indexOf('#')) + 1);
}
