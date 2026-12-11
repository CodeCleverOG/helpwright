#!/bin/sh
# Installs Helpwright (macOS and Linux):
#
#   curl -fsSL https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.sh | sh
#
# Downloads the latest release's two files, `helpwright` and `helpwright_dart_helper`, checks them against the
# release's SHA256SUMS and puts them in ~/.local/bin. Running it again updates Helpwright.
#
# It can also install the Helpwright skill for your agents, for every project and/or into apps by path.
# Running it again with the same options updates the skills too:
#
#   curl -fsSL https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.sh |
#     sh -s -- --skill claude,codex --global --project ~/apps/my_app
#
#   --skill <agents>   claude, cursor and/or codex, separated by commas
#   --global           the skill for every project (~/.claude, ~/.cursor, ~/.agents)
#   --project <path>   the skill into the app at <path> (the folder with pubspec.yaml); repeatable
#
#   HELPWRIGHT_VERSION=0.1.0       a given version instead of the latest
#   HELPWRIGHT_INSTALL_DIR=<dir>   another folder than ~/.local/bin
#   HELPWRIGHT_SKILL=<agents>, HELPWRIGHT_SKILL_GLOBAL=1, HELPWRIGHT_PROJECT=<path>   the same as the options
#
# To uninstall (removes the two files; your apps' .helpwright/ folders and skills stay):
#
#   curl -fsSL https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.sh | sh -s -- --uninstall
set -eu

# The GitHub repository Helpwright is released from (owner/name).
REPO="CodeCleverOG/helpwright"

fail() {
  echo "helpwright install: $1" >&2
  exit 1
}

usage() {
  echo "Usage: install.sh [--skill <agents>] [--global] [--project <path>]... | --uninstall"
  echo
  echo "  --skill <agents>   install the Helpwright skill for claude, cursor and/or codex (comma-separated)"
  echo "  --global           ... for every project"
  echo "  --project <path>   ... into the app at <path> (the folder with pubspec.yaml); repeatable"
  echo "  --uninstall        remove helpwright and helpwright_dart_helper"
}

dir="${HELPWRIGHT_INSTALL_DIR:-$HOME/.local/bin}"

# The options. Each --project's path is kept in "$@" as `--project <path>`, so a path may hold
# spaces.
uninstall=""
skill="${HELPWRIGHT_SKILL:-}"
global=""
case "${HELPWRIGHT_SKILL_GLOBAL:-}" in "" | 0) ;; *) global=1 ;; esac
n=$#
while [ "$n" -gt 0 ]; do
  arg=$1
  shift
  n=$((n - 1))
  case "$arg" in
    --uninstall) uninstall=1 ;;
    --global) global=1 ;;
    --skill | --project)
      [ "$n" -gt 0 ] || fail "$arg needs a value."
      value=$1
      shift
      n=$((n - 1))
      if [ "$arg" = --skill ]; then skill=$value; else set -- "$@" --project "$value"; fi
      ;;
    --skill=*) skill=${arg#--skill=} ;;
    --project=*) set -- "$@" --project "${arg#--project=}" ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) fail "unknown option $arg (see --help)." ;;
  esac
done
if [ -n "${HELPWRIGHT_PROJECT:-}" ]; then set -- "$@" --project "$HELPWRIGHT_PROJECT"; fi

if [ -n "$uninstall" ]; then
  [ -z "$skill" ] && [ -z "$global" ] && [ $# -eq 0 ] || fail "--uninstall takes no other options."
  if [ ! -e "$dir/helpwright" ] && [ ! -e "$dir/helpwright_dart_helper" ]; then
    echo "Helpwright is not installed in $dir: nothing to remove."
    exit 0
  fi
  rm -f "$dir/helpwright" "$dir/helpwright_dart_helper"
  echo "Removed helpwright and helpwright_dart_helper from $dir."
  echo "Your apps' .helpwright/ folders and installed skills are left as they are."
  exit 0
fi

# The skill options are checked before anything is downloaded.
if [ -n "$skill" ]; then
  [ -n "$(echo "$skill" | tr -d ', ')" ] || fail "--skill needs an agent (claude, cursor, codex)."
  for agent in $(echo "$skill" | tr ',' ' '); do
    case "$agent" in
      claude | cursor | codex) ;;
      *) fail "there is no agent \"$agent\" for --skill (claude, cursor, codex)." ;;
    esac
  done
  [ -n "$global" ] || [ $# -gt 0 ] ||
    fail "--skill needs where: --global (every project) and/or --project <path> (an app)."
  # Each path with ~ put in, and checked: the folder must hold the app's pubspec.yaml.
  n=$#
  while [ "$n" -gt 0 ]; do
    path=$2
    shift 2
    n=$((n - 2))
    case "$path" in
      "~") path=$HOME ;;
      "~/"*) path="$HOME/${path#"~/"}" ;;
    esac
    [ -d "$path" ] || fail "there is no folder $path (--project)."
    [ -f "$path/pubspec.yaml" ] || fail "there is no pubspec.yaml in $path: --project takes the app's root."
    set -- "$@" --project "$path"
  done
elif [ -n "$global" ] || [ $# -gt 0 ]; then
  fail "--global and --project say where the skill goes: add --skill <agents> (claude, cursor, codex)."
fi

# The platform, as the release names it. HELPWRIGHT_TARGET overrides it.
target="${HELPWRIGHT_TARGET:-}"
if [ -z "$target" ]; then
  case "$(uname -s)" in
    Darwin) os=macos ;;
    Linux) os=linux ;;
    *) fail "$(uname -s) is not supported: Helpwright runs on macOS, Linux and Windows (use install.ps1)." ;;
  esac
  case "$(uname -m)" in
    arm64 | aarch64) arch=arm64 ;;
    x86_64 | amd64) arch=x64 ;;
    *) fail "the $(uname -m) processor is not supported (only x64 and arm64)." ;;
  esac
  # A shell running under Rosetta on an Apple chip says x86_64: take the native build.
  if [ "$os" = macos ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then
    arch=arm64
  fi
  target="$os-$arch"
fi
case "$target" in
  macos-arm64 | macos-x64 | linux-x64 | linux-arm64) ;;
  *) fail "there is no Helpwright build for $target (macos-arm64, macos-x64, linux-x64, linux-arm64)." ;;
esac

if [ -n "${HELPWRIGHT_DOWNLOAD_BASE:-}" ]; then
  base="$HELPWRIGHT_DOWNLOAD_BASE"
elif [ -n "${HELPWRIGHT_VERSION:-}" ]; then
  base="https://github.com/$REPO/releases/download/v$HELPWRIGHT_VERSION"
else
  base="https://github.com/$REPO/releases/latest/download"
fi

archive="helpwright-$target.tar.gz"

fetch() {
  if command -v curl > /dev/null 2>&1; then
    curl -fsSL "$1" -o "$2" || fail "could not download $1"
  elif command -v wget > /dev/null 2>&1; then
    wget -q "$1" -O "$2" || fail "could not download $1"
  else
    fail "curl or wget is needed to download Helpwright."
  fi
}

sha256() {
  if command -v sha256sum > /dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT INT TERM

echo "Downloading $archive ..."
fetch "$base/$archive" "$tmp/$archive"
fetch "$base/SHA256SUMS" "$tmp/SHA256SUMS"
expected="$(awk -v f="$archive" '$2 == f || $2 == "*" f { print $1 }' "$tmp/SHA256SUMS")"
[ -n "$expected" ] || fail "SHA256SUMS lists no $archive."
[ "$(sha256 "$tmp/$archive")" = "$expected" ] ||
  fail "$archive does not match its checksum in SHA256SUMS. Nothing was installed."

tar -xzf "$tmp/$archive" -C "$tmp"
for f in helpwright helpwright_dart_helper; do
  [ -f "$tmp/helpwright-$target/$f" ] || fail "$archive has no $f."
done

mkdir -p "$dir"
for f in helpwright helpwright_dart_helper; do
  # Copy, then rename: a Helpwright that is running keeps its old file.
  cp "$tmp/helpwright-$target/$f" "$dir/.$f.new"
  chmod 755 "$dir/.$f.new"
  mv -f "$dir/.$f.new" "$dir/$f"
done

echo "Installed $("$dir/helpwright" --version) in $dir"
case ":$PATH:" in
  *":$dir:"*) ;;
  *)
    echo
    echo "$dir is not on your PATH. Add this line to ~/.zshrc and ~/.zshenv (or ~/.bashrc):"
    echo "  export PATH=\"$dir:\$PATH\""
    ;;
esac

# The skill, by the Helpwright just installed (it carries the skill of its own version).
if [ -n "$skill" ]; then
  echo
  if [ -n "$global" ]; then set -- --global "$@"; fi
  "$dir/helpwright" skill install "$skill" "$@" ||
    fail "Helpwright is installed, but the skill is not. Run this again, or: helpwright skill install $skill $*"
fi

echo
echo "A desktop agent (Claude Code, Cursor, an editor running Codex) reads PATH when it starts:"
if [ -n "$skill" ]; then
  echo "restart it. To update Helpwright and the skills later, run this again with the same options."
else
  echo "restart it. Then, in your app's root: helpwright skill install claude (or cursor, codex)."
  echo "After an update, run helpwright skill install again in each app."
fi
