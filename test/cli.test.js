import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/winwise.js', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });

test('bad usage exits with 2 and prints help on stderr', () => {
  for (const args of [[], ['nonsense'], ['--nope'], ['show'], ['doctor', 'x']]) {
    const result = run(...args);
    assert.equal(result.status, 2, args.join(' '));
    assert.match(result.stderr, /Usage:/);
  }
  assert.equal(run('verify', '--jobs', '0').status, 2);
});

test('an unknown name is one line, not a stack', () => {
  for (const verb of ['show', 'verify']) {
    const result = run(verb, 'no-such-trap');
    assert.equal(result.status, 2);
    assert.equal(result.stderr.trim().split('\n').length, 1);
  }
});

test('list filters by words, show prints the command that is run', () => {
  assert.match(run('list', 'nul').stdout, /^nul-file/m);
  assert.doesNotMatch(run('list', 'nul').stdout, /kill-tree/);
  assert.match(run('show', 'cmd-c').stdout, /cmd \/\/c "echo ran"/);
  assert.equal(JSON.parse(run('list', '--json').stdout).length > 60, true);
});

test('docs says that the files match', () => assert.equal(run('docs').status, 0));

test('elsewhere than Windows, proofs are not run and a named one fails clearly', { skip: process.platform === 'win32' }, () => {
  const all = run('verify');
  assert.equal(all.status, 0);
  assert.match(all.stdout, /0 proved, 0 failed/);
  const one = run('verify', 'cmd-c');
  assert.equal(one.status, 1);
  assert.match(one.stdout, /needs Windows/);
  assert.equal(run('doctor').status, 2);
});
