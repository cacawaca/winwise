import { spawnSync } from 'node:child_process';
import { release } from 'node:os';
import { cleanEnv, findShells, isStoreAlias, onPath } from './shells.js';

const PS_FACTS = `$k = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\FileSystem'
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
@{ version = $PSVersionTable.PSVersion.ToString(); acp = [Text.Encoding]::Default.CodePage
console = [Console]::OutputEncoding.CodePage; policy = (Get-ExecutionPolicy).ToString(); admin = $admin; longPaths = (Get-ItemProperty $k).LongPathsEnabled
devMode = (Get-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\AppModelUnlock -ErrorAction SilentlyContinue).AllowDevelopmentWithoutDevLicense } | ConvertTo-Json -Compress`;

export function output(exe, args, options = {}) {
  const result = spawnSync(exe, args, { encoding: 'utf8', timeout: 15000, windowsHide: true, env: cleanEnv(), ...options });
  return result.status === 0 ? result.stdout.trim() : null;
}

/** Store placeholders for python3/python that only print an advertisement. */
function findStoreStub() {
  return [...onPath('python3.exe'), ...onPath('python.exe')].filter(isStoreAlias)
    .find((file) => /Microsoft Store/.test(spawnSync(file, ['--version'], { encoding: 'utf8', timeout: 10000, windowsHide: true }).stderr ?? '')) ?? null;
}

let cached;
/** Read-only facts about this PC that decide which proofs apply. */
export function facts() {
  if (cached || process.platform !== 'win32') return cached ??= { shells: findShells() };
  const shells = findShells();
  const ps = shells.ps51 ? JSON.parse(output(shells.ps51, ['-NoProfile', '-NonInteractive', '-Command', PS_FACTS]) ?? '{}') : {};
  return cached = {
    shells, build: Number(release().split('.')[2]), acp: ps.acp, oem: ps.console, policy: ps.policy, admin: ps.admin,
    longPaths: ps.longPaths === 1, devMode: ps.devMode === 1, ps51: ps.version ?? null,
    ps7: shells.ps7 && output(shells.ps7, ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()']),
    gitBash: shells.bash && output(shells.bash, ['-c', 'echo $BASH_VERSION']), git: output('git', ['--version'])?.replace('git version ', '') ?? null,
    python: shells.python && output(shells.python, ['-c', 'import platform; print(platform.python_version())']),
    pyUtf8: shells.python && output(shells.python, ['-c', 'import sys; print(sys.flags.utf8_mode)']) === '1',
    storeStub: findStoreStub(), node: process.versions.node,
  };
}

/** The part of the facts that belongs in a report: versions only, no paths. */
export const versions = ({ build, ps51, ps7, gitBash, git, python, node, acp, oem }) => ({ windows: build && `10.0.${build}`, ps51, ps7, gitBash, git, python, node, ansiCodePage: acp, consoleCodePage: oem });
