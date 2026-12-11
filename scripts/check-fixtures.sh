#!/usr/bin/env bash
# Checks that every fixture app in fixtures/ is ready to scan (`pnpm test:fixtures`):
# dependencies resolve from the committed pubspec.lock, generated code is produced the way the app
# declares it (gen-l10n via `flutter pub get`, build_runner or slang when it is a dependency), the code is
# dart-formatted (golden artifacts refer to line numbers), and `flutter analyze` reports no errors.
#
# A fixture that passed is skipped until its files (all git sees, except `expected/`) or the
# Flutter version change: the pass is stamped in its `.dart_tool/`. `HELPWRIGHT_FIXTURES_FORCE=1`
# checks every fixture again (after the pub cache was pruned, or generated code deleted).
set -euo pipefail
cd "$(dirname "$0")/../fixtures"

only="${1:-}"
# The whole output first: `| head -1` closes the pipe early, and flutter then exits 255 (pipefail).
flutter_version="$(flutter --version 2>/dev/null)"
flutter_version="${flutter_version%%$'\n'*}"
failed=()
skipped=0
for dir in */; do
  name="${dir%/}"
  [[ -f "$name/pubspec.yaml" ]] || continue
  [[ -z "$only" || "$only" == "$name" ]] || continue
  stamp="$name/.dart_tool/helpwright-fixture-check"
  key="$(
    cd "$name"
    echo "$flutter_version"
    git ls-files -z --cached --others --exclude-standard -- . ':!expected' |
      xargs -0 shasum
  )"
  key="$(shasum <<<"$key")"
  if [[ "${HELPWRIGHT_FIXTURES_FORCE:-}" != 1 && -f "$stamp" && "$(cat "$stamp")" == "$key" ]]; then
    skipped=$((skipped + 1))
    continue
  fi
  echo "── $name"
  # Each step is chained: `set -e` doesn't apply inside a test like this `if`.
  if (
    cd "$name" &&
      flutter pub get --enforce-lockfile >/dev/null &&
      if grep -q '^  build_runner:' pubspec.yaml; then
        dart run build_runner build --delete-conflicting-outputs >/dev/null
      fi &&
      if grep -q '^  slang:' pubspec.yaml; then
        dart run slang >/dev/null
      fi &&
      # Only the fixture's own files: generated code (gitignored) is not ours to format.
      git ls-files -z --cached --others --exclude-standard -- '*.dart' |
      xargs -0 dart format --output=none --set-exit-if-changed &&
      flutter analyze --no-pub --no-fatal-infos --no-fatal-warnings
  ); then
    echo "$key" >"$stamp"
  else
    rm -f "$stamp"
    failed+=("$name")
  fi
done

if ((${#failed[@]})); then
  echo "✖ fixtures failing: ${failed[*]}" >&2
  exit 1
fi
echo "✔ all fixtures ready ($skipped unchanged, skipped)"
