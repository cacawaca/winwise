import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

/** PowerShell takes npm.ps1 only from the folder where npm is found first. Node has it since version 22. */
const npmHasPs1 = () => {
  const folder = (process.env.PATH ?? '').split(delimiter).find((dir) => existsSync(join(dir, 'npm.cmd')));
  return folder !== undefined && existsSync(join(folder, 'npm.ps1'));
};
const PKG = (scripts) => JSON.stringify({ name: 'x', version: '1.0.0', scripts });

export default [
  {
    id: 'spawn-npm', topic: 'npm',
    claim: 'npm, npx, pnpm, yarn, tsc and other tools installed by npm are `.cmd` files. Node cannot start them directly: ENOENT for `npm`, EINVAL for `npm.cmd`.',
    wrong: { shell: 'node', run: "import { spawnSync } from 'node:child_process';\nfor (const name of ['npm', 'npm.cmd']) console.log(spawnSync(name, ['--version']).error?.code);", see: 'ENOENT, EINVAL', ok: (r) => r.out === 'ENOENT\nEINVAL\n' },
    right: { shell: 'node', run: "import { spawnSync } from 'node:child_process';\nconsole.log(spawnSync('npm --version', { shell: true }).status);", note: 'With `shell: true` cmd parses the line, so quote or refuse untrusted arguments.', ok: (r) => r.out === '0\n' },
  },
  {
    id: 'npm-ps1-policy', topic: 'npm', needs: ['ps51'],
    when: () => !npmHasPs1() && 'npm.ps1 not found (Node 22 and newer have it)',
    claim: 'Node 22 and newer also install `npm.ps1`, and PowerShell prefers it. Under the default policy of Windows clients (Restricted) it is blocked, `npm.cmd` is not.',
    wrong: { shell: 'ps51', run: 'powershell -NoProfile -ExecutionPolicy Restricted -Command "npm --version"', see: 'PSSecurityException, UnauthorizedAccess', ok: (r) => r.err.includes('UnauthorizedAccess') },
    right: { shell: 'ps51', run: 'powershell -NoProfile -ExecutionPolicy Restricted -Command "npm.cmd --version"', note: 'No need to change the policy of the machine.', ok: (r) => /^\d+\.\d+/.test(r.out) },
  },
  {
    id: 'npm-script-env', topic: 'npm',
    claim: 'npm runs package.json scripts with cmd, whichever shell you use. `NODE_ENV=test node ...` fails there.',
    setup: ({ write }) => {
      write('package.json', PKG({ bad: 'NODE_ENV=test node -p process.env.NODE_ENV', good: 'node --env-file=test.env -p process.env.MODE' }));
      write('test.env', 'MODE=test\n');
    },
    wrong: { shell: 'cmd', run: 'npm run -s bad', show: 'npm run -s bad', see: 'NODE_ENV is not recognized as a command', ok: (r) => r.code === 1 && r.err.includes('NODE_ENV') },
    right: { shell: 'cmd', run: 'npm run -s good', note: 'Here `good` is `node --env-file=test.env ...`. The `cross-env` package is the usual alternative.', ok: (r) => r.out === 'test\n' },
  },
  {
    id: 'kill-tree', topic: 'processes',
    claim: 'Killing a process leaves its children alive. After `spawn(..., { shell: true })` you kill cmd, and the server keeps its port.',
    setup: ({ write }) => { write('child.js', "require('fs').writeFileSync(process.argv[2], String(process.pid)); setTimeout(() => {}, 15000);"); write('lib.mjs', LIB); },
    wrong: { shell: 'node', run: "import { start, alive } from './lib.mjs';\nconst { shell, childPid } = await start('a');\nshell.kill();\nconsole.log(await alive(childPid));", show: 'shell.kill();', see: 'the child is still alive (`true`)', ok: (r) => r.out === 'true\n' },
    right: { shell: 'node', run: "import { execFileSync } from 'node:child_process';\nimport { start, alive } from './lib.mjs';\nconst { shell, childPid } = await start('b');\nexecFileSync('taskkill', ['/PID', String(shell.pid), '/T', '/F']);\nconsole.log(await alive(childPid));", show: "execFileSync('taskkill', ['/PID', String(shell.pid), '/T', '/F']);", note: 'Never `taskkill /IM node.exe`: it ends every Node program of the user, which can include the agent.', ok: (r) => r.out === 'false\n' },
  },
  {
    id: 'python3-alias', topic: 'python',
    when: ({ storeStub }) => !storeStub && 'no Microsoft Store alias for python3 on this PC',
    claim: '`python3` (sometimes `python`) can be a Microsoft Store placeholder: it is found on PATH, prints "Python was not found" and exits with 49 in Git Bash and 9009 elsewhere.',
    wrong: { shell: 'node', run: "import { spawnSync } from 'node:child_process';\nconst r = spawnSync(process.env.STORE_STUB, ['--version']);\nconsole.log(r.status, String(r.stderr));", show: 'python3 --version', see: '"Python was not found", exit code 9009', ok: (r) => /^9009 Python was not found/.test(r.out) },
    right: { shell: 'python', run: 'import sys; print(sys.version_info[0])', show: 'python -c "import sys; print(sys.executable)"', note: 'On Windows try `python`, then `py -3`.', ok: (r) => r.out === '3\n' },
  },
  {
    id: 'python-print', topic: 'python',
    when: ({ pyUtf8 }) => pyUtf8 && 'this Python uses UTF-8 by default',
    claim: 'When its output is captured, Python prints in the system code page and stops at the first arrow, check mark or emoji.',
    wrong: { shell: 'python', run: "print('\\u2705')", see: 'UnicodeEncodeError', ok: (r) => r.code === 1 && r.err.includes('UnicodeEncodeError') },
    right: { shell: 'python', env: { PYTHONUTF8: '1' }, run: "print('\\u2705')", note: 'With `PYTHONUTF8=1` in the environment, or `python -X utf8`.', ok: (r) => r.out === '\u2705\n' },
  },
  {
    id: 'python-open', topic: 'python',
    when: ({ pyUtf8 }) => pyUtf8 && 'this Python uses UTF-8 by default',
    claim: '`open()` without `encoding` reads UTF-8 files as the system code page: garbled text or UnicodeDecodeError.',
    setup: ({ write }) => write('a.txt', '— é'),
    wrong: { shell: 'python', run: "print(ascii(open('a.txt', errors='replace').read()))", show: "open('a.txt').read()", see: 'wrong characters', ok: (r) => r.code === 0 && r.out !== "'\\u2014 \\xe9'\n" },
    right: { shell: 'python', run: "print(ascii(open('a.txt', encoding='utf-8').read()))", show: "open('a.txt', encoding='utf-8').read()", ok: (r) => r.out === "'\\u2014 \\xe9'\n" },
  },
  {
    id: 'same-name', topic: 'cmd',
    claim: 'Outside Git Bash, `timeout`, `find` and `sort` are different Windows programs. `timeout` also refuses to run without a console input.',
    wrong: { shell: 'cmd', run: 'timeout 5 node -v & find . -name x', see: 'both fail', ok: (r) => r.code !== 0 && r.out === '' && r.err !== '' },
    right: { shell: 'bash', run: 'timeout 5 node -p 1; find . -name x', note: 'Run them in Git Bash. In PowerShell: `Start-Sleep 5`, `Get-ChildItem -Recurse -Filter x`.', ok: (r) => r.out === '1\n' && r.code === 0 },
  },
  {
    id: 'cmd-errorlevel', topic: 'cmd',
    claim: '`%ERRORLEVEL%` in the same line is replaced before the first command runs, so it shows an old value.',
    wrong: { shell: 'cmd', run: 'cmd /c exit 3 & echo %ERRORLEVEL%', see: '`0`', ok: (r) => r.out === '0\n' },
    right: { shell: 'cmd', run: 'cmd /c exit 3 || echo failed', ok: (r) => r.out === 'failed\n' },
  },
  {
    id: 'cmd-set-space', topic: 'cmd',
    claim: '`set A=b && ...` puts the space before `&&` into the value.',
    wrong: { shell: 'cmd', run: 'set MODE=test && node -p "[process.env.MODE]"', see: "`[ 'test ' ]`", ok: (r) => r.out === "[ 'test ' ]\n" },
    right: { shell: 'cmd', run: 'set "MODE=test" && node -p "[process.env.MODE]"', ok: (r) => r.out === "[ 'test' ]\n" },
  },
  {
    id: 'cmd-quotes', topic: 'cmd',
    claim: 'Single quotes are ordinary characters and `^` disappears outside double quotes: `npm i pkg@^1.2` asks for `pkg@1.2`.',
    wrong: { shell: 'cmd', run: 'node -p "process.argv.slice(1)" \'a b\' pkg@^1.2', see: "`[ \"'a\", \"b'\", 'pkg@1.2' ]`", ok: (r) => r.out === "[ \"'a\", \"b'\", 'pkg@1.2' ]\n" },
    right: { shell: 'cmd', run: 'node -p "process.argv.slice(1)" "a b" "pkg@^1.2"', ok: (r) => r.out === "[ 'a b', 'pkg@^1.2' ]\n" },
  },
  {
    id: 'cmd-semicolon', topic: 'cmd',
    claim: '`;` does not separate commands, `&` does.',
    wrong: { shell: 'cmd', run: 'echo a ; echo b', see: '`a ; echo b`', ok: (r) => r.out === 'a ; echo b\n' },
    right: { shell: 'cmd', run: 'echo a& echo b', ok: (r) => r.out === 'a\nb\n' },
  },
];

const LIB = `import { spawn } from 'node:child_process';
import fs from 'node:fs';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
export async function start(name) {
  const shell = spawn('node child.js ' + name, { shell: true, windowsHide: true, stdio: 'ignore' });
  while (!fs.existsSync(name) || !fs.readFileSync(name, 'utf8')) await sleep(30);
  return { shell, childPid: Number(fs.readFileSync(name, 'utf8')) };
}
export async function alive(pid) {
  await sleep(400);
  try { process.kill(pid, 0); } catch { return false; }
  process.kill(pid);
  return true;
}
`;
