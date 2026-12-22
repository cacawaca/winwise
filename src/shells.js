import { spawn, spawnSync } from 'node:child_process';
import { existsSync, lstatSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';

const isWindows = process.platform === 'win32';
const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';
const systemRoot = process.env.SystemRoot ?? 'C:\\Windows';

// existsSync says false for the aliases in WindowsApps, because opening them fails with EACCES.
const present = (file) => Boolean(lstatSync(file, { throwIfNoEntry: false }));

/** Every match for `name` on PATH, in order. */
export const onPath = (name, path = process.env.PATH ?? '') => [...new Set(path.split(delimiter).filter(Boolean)
  .map((dir) => join(dir.replaceAll('"', ''), name)))].filter(present);

const firstExisting = (files) => files.find((file) => file && existsSync(file)) ?? null;

/** Git Bash, never the WSL launcher C:\Windows\System32\bash.exe. */
export function findGitBash() {
  const roots = onPath('git.exe').flatMap((git) => [join(dirname(git), '..'), join(dirname(git), '..', '..')]);
  return firstExisting([process.env.CLAUDE_CODE_GIT_BASH_PATH,
    ...[...roots, join(programFiles, 'Git')].map((root) => existsSync(join(root, 'usr', 'bin', 'bash.exe')) && join(root, 'bin', 'bash.exe'))]);
}

/** True for the zero-length aliases in WindowsApps, which may only open the Microsoft Store. */
export const isStoreAlias = (file) => /\\Microsoft\\WindowsApps\\[^\\]+$/i.test(file);

function findPython() {
  return onPath('python.exe').filter((file) => !isStoreAlias(file))
    .find((file) => spawnSync(file, ['-c', 'pass'], { timeout: 10000, windowsHide: true }).status === 0) ?? null;
}

export const SHELL_NAMES = { ps51: 'Windows PowerShell 5.1', ps7: 'PowerShell 7', bash: 'Git Bash', cmd: 'cmd', node: 'Node.js', python: 'Python' };

let cached;
/** Paths of the shells on this machine; null when one is missing. */
export function findShells() {
  if (!isWindows) return { ps51: null, ps7: null, bash: null, cmd: null, node: process.execPath, python: null };
  return cached ??= {
    ps51: firstExisting([join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')]),
    ps7: firstExisting([...onPath('pwsh.exe').filter((file) => !isStoreAlias(file)), join(programFiles, 'PowerShell', '7', 'pwsh.exe'), ...onPath('pwsh.exe')]),
    bash: findGitBash(),
    cmd: firstExisting([process.env.ComSpec, join(systemRoot, 'System32', 'cmd.exe')]),
    node: process.execPath,
    python: findPython(),
  };
}

// Settings that an agent, a profile or a parent shell may have put in place and that would change what a proof measures.
const NOISE = /^(PSModulePath|MSYS.*|CHERE_INVOKING|PYTHON.*|LANG|LC_.*|GIT_.*|NODE_OPTIONS|NODE_TEST_CONTEXT|BASH_ENV|ENV|SHELLOPTS|npm_.*|NO_COLOR|FORCE_COLOR)$/i;

export function cleanEnv(extra = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !NOISE.test(name)));
  // Git Bash puts its own find, sort and timeout in front of the Windows ones; bin\\bash.exe adds them back for itself.
  const pathName = Object.keys(env).find((name) => name.toLowerCase() === 'path');
  if (pathName) env[pathName] = env[pathName].split(delimiter).filter((dir) => !/\\Git\\(usr|mingw64|ucrt64|clangarm64)\\/i.test(`${dir}\\`)).join(delimiter);
  return { ...env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', ...extra };
}

const PS_FLAGS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command'];

function invocation(shell, script) {
  if (shell === 'ps51' || shell === 'ps7') return { args: [...PS_FLAGS, script] };
  if (shell === 'cmd') return { args: ['/d', '/s', '/c', `"${script}"`], windowsVerbatimArguments: true };
  if (shell === 'bash') return { args: ['-s'], input: script }; // stdin: a -c argument would lose backslashes, see bash-c-backslashes
  if (shell === 'node') return { args: ['--input-type=module', '-'], input: script };
  return { args: ['-'], input: script };
}

/** Ends a process that winwise itself started, with its children. */
export const killTree = (pid) => spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });

/** Runs one script in its own hidden console, so nothing it does to the code page reaches the caller. */
export function runIn(shell, script, { cwd, env, timeout = 60000, exe = findShells()[shell] } = {}) {
  const { args, input = '', ...options } = invocation(shell, script);
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, env: cleanEnv(env), windowsHide: true, ...options });
    const chunks = { stdout: [], stderr: [] };
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; killTree(child.pid); }, timeout);
    for (const name of ['stdout', 'stderr']) child[name].on('data', (chunk) => chunks[name].push(chunk));
    child.stdin.on('error', () => {}); // the program may end without reading its input
    child.stdin.end(input);
    child.on('error', (error) => { clearTimeout(timer); reject(error); });
    child.on('close', (code) => {
      clearTimeout(timer);
      const raw = Buffer.concat(chunks.stdout);
      const text = (buffer) => buffer.toString('utf8').replaceAll('\r\n', '\n');
      resolve({ code, out: text(raw), err: text(Buffer.concat(chunks.stderr)), raw, timedOut });
    });
  });
}
