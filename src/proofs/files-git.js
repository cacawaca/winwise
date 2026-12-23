import { commit, gitInit } from './helpers.js';

const LONG = Array(3).fill('n'.repeat(90)).join('/');

export default [
  {
    id: 'autocrlf', topic: 'line endings',
    claim: 'Git for Windows is usually installed with `core.autocrlf=true`: shell scripts get CRLF on checkout and then break in Docker, WSL or on a server.',
    setup: ({ write, run }) => { write('run.sh', 'echo 1\n'); run(`${gitInit} && git config core.autocrlf true`); commit(run); },
    wrong: { shell: 'cmd', run: 'del run.sh & git checkout -q -- run.sh', show: 'git checkout -q -- run.sh', see: 'the file now has CRLF, `git status` shows no change', ok: (r, { read }) => read('run.sh').includes('\r\n') },
    right: { shell: 'cmd', run: 'echo *.sh text eol=lf> .gitattributes & del run.sh & git checkout -q -- run.sh', show: 'echo *.sh text eol=lf> .gitattributes', note: 'Put this line in `.gitattributes`. `git config core.autocrlf` shows the current value.', ok: (r, { read }) => !read('run.sh').includes('\r') },
  },
  {
    id: 'case-rename-git', topic: 'names',
    claim: 'Git does not see a rename that changes only upper and lower case. Imports work here and fail on Linux.',
    setup: ({ write, run }) => { write('Button.js', 'x\n'); run(gitInit); commit(run); },
    wrong: { shell: 'bash', run: 'mv Button.js button.js; git add -A; git status --short; git ls-files', show: 'mv Button.js button.js; git add -A', see: 'no change; the repository still says `Button.js`', ok: (r) => r.out === 'Button.js\n' },
    right: { shell: 'bash', run: 'git mv Button.js button.js; git ls-files', show: 'git mv Button.js button.js', ok: (r) => r.out === 'button.js\n' },
  },
  {
    id: 'case-rename-folder', topic: 'names',
    claim: '`Rename-Item` changes the case of a file but refuses for a folder.',
    setup: ({ mkdir }) => mkdir('Lib'),
    wrong: { shell: 'ps51', run: 'Rename-Item Lib lib', see: 'RenameItemIOError', ok: (r, { list }) => r.code === 1 && list().includes('Lib') },
    right: { shell: 'ps51', run: 'Rename-Item Lib lib_; Rename-Item lib_ lib', ok: (r, { list }) => list().includes('lib') },
  },
  {
    id: 'reserved-names', topic: 'names',
    when: ({ build }) => build < 22000 && 'older Windows refuses to create the file at all',
    claim: 'Windows 11 lets you create `aux.js` or `con.md`, but Git cannot add them.',
    setup: ({ write, run }) => { write('aux.js', 'x\n'); run(gitInit); },
    wrong: { shell: 'cmd', run: 'git add aux.js', see: 'No such file or directory, exit code 128', ok: (r) => r.code === 128 },
    right: { shell: 'bash', run: 'mv aux.js auxiliary.js; git add auxiliary.js; git ls-files', show: 'mv aux.js auxiliary.js', note: 'Reserved: con, prn, aux, nul, com1-9, lpt1-9, with any extension.', ok: (r) => r.out === 'auxiliary.js\n' },
  },
  {
    id: 'git-long-path', topic: 'long paths',
    claim: 'Git skips files whose path is longer than about 260 characters. `git add` prints a warning and returns 0, so they are missing from the commit.',
    setup: ({ write, run }) => { write(`${LONG}/f.txt`, 'x'); run(gitInit); },
    wrong: { shell: 'cmd', run: 'git add . && git ls-files', show: 'git add .', see: 'warning "Filename too long", exit code 0, nothing added', ok: (r) => r.code === 0 && r.out === '' && r.err.includes('Filename too long') },
    right: { shell: 'cmd', run: 'git -c core.longpaths=true add . && git ls-files', show: 'git -c core.longpaths=true add .', ok: (r) => r.out.includes('f.txt') },
  },
  {
    id: 'folder-in-use', topic: 'locks',
    claim: 'A folder that is the current directory of any running process (dev server, terminal, watcher) cannot be deleted or renamed: EBUSY (in Node 24 sometimes EPERM), "being used by another process". Trying again does not help; find and stop that process.',
    setup: ({ mkdir, background }) => { mkdir('d'); return background('setTimeout(() => {}, 20000)', { cwd: 'd' }); },
    wrong: { shell: 'node', run: "import fs from 'node:fs';\ntry { fs.rmSync('d', { recursive: true }); } catch (e) { console.log(e.code); }", see: 'EBUSY or EPERM', ok: (r, { has }) => /^(EBUSY|EPERM)\n$/.test(r.out) && has('d') },
    right: { shell: 'node', run: "import fs from 'node:fs';\nimport { execFileSync } from 'node:child_process';\nexecFileSync('taskkill', ['/PID', process.env.CHILD_PID, '/T', '/F']);\nfs.rmSync('d', { recursive: true, maxRetries: 5, retryDelay: 100 });", note: 'Stop your own process by its number first.', ok: (r, { has }) => !has('d') },
  },
  {
    id: 'exe-in-use', topic: 'locks',
    claim: 'A running program cannot be overwritten (a rebuild fails), but it can be renamed.',
    setup: ({ copyNode, background }) => { copyNode('app.exe'); return background('setTimeout(() => {}, 20000)', { exe: 'app.exe' }); },
    wrong: { shell: 'node', run: "import fs from 'node:fs';\ntry { fs.writeFileSync('app.exe', 'new'); } catch (e) { console.log(e.code); }", see: 'EBUSY', ok: (r) => r.out === 'EBUSY\n' },
    right: { shell: 'node', run: "import fs from 'node:fs';\nfs.renameSync('app.exe', 'app.old.exe');\nfs.writeFileSync('app.exe', 'new');\nconsole.log('replaced');", note: 'Or stop the program first.', ok: (r) => r.out === 'replaced\n' },
  },
  {
    id: 'symlink-rights', topic: 'links',
    when: ({ admin }) => admin && 'administrators may create symlinks',
    claim: '`New-Item -ItemType SymbolicLink` needs administrator rights in 5.1, even in Developer Mode. A junction does not.',
    setup: ({ mkdir }) => mkdir('real'),
    wrong: { shell: 'ps51', run: 'New-Item -ItemType SymbolicLink -Path link -Target real', see: 'NewItemSymbolicLinkElevationRequired', ok: (r) => r.err.includes('ElevationRequired') },
    right: { shell: 'ps51', run: 'New-Item -ItemType Junction -Path link -Target real | Out-Null; Test-Path link', show: 'New-Item -ItemType Junction -Path link -Target real', note: 'With Developer Mode on, `cmd /c mklink /D link real` makes a real symlink.', ok: (r) => r.out === 'True\n' },
  },
];
