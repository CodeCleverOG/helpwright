# Installs Helpwright (Windows 10 and later):
#
#   irm https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.ps1 | iex
#
# Downloads the latest release's two files, helpwright.exe and helpwright_dart_helper.exe, checks them against
# the release's SHA256SUMS, puts them in %LOCALAPPDATA%\Programs\helpwright and adds that folder to your
# user Path. Running it again updates Helpwright.
#
#   $env:HELPWRIGHT_VERSION = '0.1.0'      a given version instead of the latest
#   $env:HELPWRIGHT_INSTALL_DIR = '<dir>'  another folder
#
# It can also install the Helpwright skill for your agents, for every project and/or into apps by path.
# Running it again with the same options updates the skills too. `irm | iex` passes no options, so
# run the script as a script block to give them:
#
#   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.ps1))) `
#     -Skill claude,codex -Global -Project C:\apps\my_app
#
#   -Skill <agents>    claude, cursor and/or codex
#   -Global            the skill for every project (~\.claude, ~\.cursor, ~\.agents)
#   -Project <paths>   the skill into the apps at <paths> (the folders with pubspec.yaml)
#
# or set them before `irm | iex`: $env:HELPWRIGHT_SKILL = 'claude,codex'; $env:HELPWRIGHT_SKILL_GLOBAL = '1';
# $env:HELPWRIGHT_PROJECT = 'C:\apps\my_app'
#
# To uninstall (removes the two files and the folder from your user Path; your apps' .helpwright/
# folders and skills stay):
#
#   $env:HELPWRIGHT_UNINSTALL = '1'; irm https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.ps1 | iex
param(
  [string[]]$Skill = @(),
  [switch]$Global,
  [string[]]$Project = @(),
  [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'

# The GitHub repository Helpwright is released from (owner/name).
$Repo = 'CodeCleverOG/helpwright'

# Throw, never exit: under `irm | iex`, exit would close the user's PowerShell window.
function Fail([string]$Message) { throw "helpwright install: $Message" }

$dir = if ($env:HELPWRIGHT_INSTALL_DIR) { $env:HELPWRIGHT_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\helpwright' }

function Uninstall {
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  $parts = @($userPath -split ';' | Where-Object { $_ })
  $onPath = $parts -contains $dir
  $files = 'helpwright.exe', 'helpwright_dart_helper.exe' | ForEach-Object { Join-Path $dir $_ } | Where-Object { Test-Path $_ }
  if (-not $files -and -not $onPath) {
    Write-Host "Helpwright is not installed in ${dir}: nothing to remove."
    return
  }
  $files | ForEach-Object { Remove-Item -Force $_ }
  if ((Test-Path $dir) -and -not (Get-ChildItem -Force $dir)) { Remove-Item -Force $dir }
  if ($onPath) {
    [Environment]::SetEnvironmentVariable('Path', (($parts | Where-Object { $_ -ne $dir }) -join ';'), 'User')
  }
  Write-Host "Removed helpwright.exe and helpwright_dart_helper.exe from $dir$(if ($onPath) { ' and that folder from your user Path' })."
  Write-Host 'Your apps'' .helpwright/ folders and installed skills are left as they are.'
}

# The options, from the parameters or the environment.
$agents = @($Skill + @($env:HELPWRIGHT_SKILL) | ForEach-Object { "$_" -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$everyProject = $Global.IsPresent -or ($env:HELPWRIGHT_SKILL_GLOBAL -and $env:HELPWRIGHT_SKILL_GLOBAL -ne '0')
$projects = @($Project + @($env:HELPWRIGHT_PROJECT) | Where-Object { $_ })

if ($Uninstall -or $env:HELPWRIGHT_UNINSTALL) {
  # Cleared so a later install in this window doesn't uninstall again.
  if ($env:HELPWRIGHT_UNINSTALL) { Remove-Item Env:HELPWRIGHT_UNINSTALL }
  if ($Skill -or $Global -or $Project) { Fail '-Uninstall takes no other options.' }
  Uninstall
  return
}

# The skill options are checked before anything is downloaded.
if ($agents) {
  foreach ($a in $agents) {
    if ($a -notin 'claude', 'cursor', 'codex') { Fail "there is no agent `"$a`" for -Skill (claude, cursor, codex)." }
  }
  if (-not $everyProject -and -not $projects) {
    Fail '-Skill needs where: -Global (every project) and/or -Project <path> (an app).'
  }
  # Each path with ~ put in and made absolute, and checked: it must hold the app's pubspec.yaml.
  $projects = @(foreach ($p in $projects) {
    if ($p -eq '~') { $p = $HOME }
    elseif ($p -match '^~[\\/]') { $p = Join-Path $HOME $p.Substring(2) }
    $p = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($p)
    if (-not (Test-Path -PathType Container $p)) { Fail "there is no folder $p (-Project)." }
    if (-not (Test-Path -PathType Leaf (Join-Path $p 'pubspec.yaml'))) {
      Fail "there is no pubspec.yaml in ${p}: -Project takes the app's root."
    }
    $p
  })
} elseif ($everyProject -or $projects) {
  Fail '-Global and -Project say where the skill goes: add -Skill <agents> (claude, cursor, codex).'
}

# Windows on Arm runs the x64 build.
$target = if ($env:HELPWRIGHT_TARGET) { $env:HELPWRIGHT_TARGET } else { 'windows-x64' }
if ($target -ne 'windows-x64') { Fail "there is no Helpwright build for $target (windows-x64)." }

if ($env:HELPWRIGHT_DOWNLOAD_BASE) {
  $base = $env:HELPWRIGHT_DOWNLOAD_BASE
} elseif ($env:HELPWRIGHT_VERSION) {
  $base = "https://github.com/$Repo/releases/download/v$($env:HELPWRIGHT_VERSION)"
} else {
  $base = "https://github.com/$Repo/releases/latest/download"
}

$archive = "helpwright-$target.zip"

function Fetch([string]$Url, [string]$Out) {
  try {
    if ($Url.StartsWith('file://')) { Copy-Item ([Uri]$Url).LocalPath $Out }
    else { Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Out }
  } catch { Fail "could not download $Url ($($_.Exception.Message))" }
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("helpwright-" + [Guid]::NewGuid())
New-Item -ItemType Directory -Force $tmp | Out-Null
try {
  Write-Host "Downloading $archive ..."
  Fetch "$base/$archive" (Join-Path $tmp $archive)
  Fetch "$base/SHA256SUMS" (Join-Path $tmp 'SHA256SUMS')
  $expected = Get-Content (Join-Path $tmp 'SHA256SUMS') |
    ForEach-Object { $p = $_ -split '\s+'; if ($p[1] -eq $archive -or $p[1] -eq "*$archive") { $p[0] } } |
    Select-Object -First 1
  if (-not $expected) { Fail "SHA256SUMS lists no $archive." }
  $actual = (Get-FileHash -Algorithm SHA256 (Join-Path $tmp $archive)).Hash.ToLower()
  if ($actual -ne $expected.ToLower()) { Fail "$archive does not match its checksum in SHA256SUMS. Nothing was installed." }

  Expand-Archive -Path (Join-Path $tmp $archive) -DestinationPath $tmp -Force
  $from = Join-Path $tmp "helpwright-$target"
  foreach ($f in 'helpwright.exe', 'helpwright_dart_helper.exe') {
    if (-not (Test-Path (Join-Path $from $f))) { Fail "$archive has no $f." }
  }
  New-Item -ItemType Directory -Force $dir | Out-Null
  foreach ($f in 'helpwright.exe', 'helpwright_dart_helper.exe') {
    Copy-Item -Force (Join-Path $from $f) (Join-Path $dir $f)
  }
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

$version = & (Join-Path $dir 'helpwright.exe') --version
Write-Host "Installed $version in $dir"

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if (-not (($userPath -split ';') -contains $dir)) {
  [Environment]::SetEnvironmentVariable('Path', ($(if ($userPath) { "$userPath;" } else { '' }) + $dir), 'User')
  Write-Host "Added $dir to your user Path. Open a new terminal to use helpwright."
}

# The skill, by the Helpwright just installed (it carries the skill of its own version).
if ($agents) {
  Write-Host ''
  $skillArgs = @('skill', 'install', ($agents -join ','))
  if ($everyProject) { $skillArgs += '--global' }
  foreach ($p in $projects) { $skillArgs += '--project', $p }
  & (Join-Path $dir 'helpwright.exe') @skillArgs
  if ($LASTEXITCODE -ne 0) {
    Fail "Helpwright is installed, but the skill is not. Run this again, or: helpwright $($skillArgs -join ' ')"
  }
}

Write-Host ''
Write-Host 'A desktop agent (Claude Code, Cursor, an editor running Codex) reads Path when it starts:'
if ($agents) {
  Write-Host 'restart it. To update Helpwright and the skills later, run this again with the same options.'
} else {
  Write-Host 'restart it. Then, in your app''s root: helpwright skill install claude (or cursor, codex).'
  Write-Host 'After an update, run helpwright skill install again in each app.'
}
