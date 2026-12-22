import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { doctor, proofs, verify, whyNot } from '../src/index.js';
import { cleanEnv, isStoreAlias } from '../src/shells.js';

const windowsOnly = { skip: process.platform !== 'win32' && 'proofs need Windows' };
const node = (run, ok) => ({ shell: 'node', run, see: '', ok });

// A few cheap proofs from different shells. The full set takes minutes on a busy PC: `node bin/winwise.js verify`, which CI also runs.
const SAMPLE = ['and-and', 'brackets-delete', 'cmd-c', 'nul-file', 'cmd-set-space', 'python-print'];

test('a sample of the proofs holds here', windowsOnly, async () => {
  const results = await verify(proofs.filter((proof) => SAMPLE.includes(proof.id)));
  assert.deepEqual(results.filter((result) => result.status === 'FAIL'), []);
});

test('a claim that is false is reported as FAIL, and so is a broken setup', windowsOnly, async () => {
  const [wrong, broken] = await verify([
    { id: 'x', right: node('console.log(1)', (r) => r.out === '2\n') },
    { id: 'y', setup: () => { throw new Error('no'); }, right: node('', () => true) },
  ]);
  assert.equal(wrong.status, 'FAIL');
  assert.equal(wrong.steps[0].out, '1\n');
  assert.equal(broken.status, 'FAIL');
});

test('temporary folders and background processes are removed, also after a failure', windowsOnly, async () => {
  let pid;
  let dir;
  await verify([{ id: 'x', setup: async (space) => { dir = space.dir; await space.background('setTimeout(() => {}, 60000)'); pid = Number(space.env.CHILD_PID); }, right: node('', () => false) }]);
  assert.ok(!readdirSync(tmpdir()).some((name) => dir.endsWith(name)));
  assert.throws(() => process.kill(pid, 0));
});

test('a missing shell is named', windowsOnly, () => {
  const proof = proofs.find(({ id }) => id === 'ps7-operators');
  assert.equal(whyNot(proof, { shells: { ps7: null } }), 'PowerShell 7 not found');
  assert.equal(whyNot(proof, { shells: { ps7: 'pwsh.exe' } }), null);
});

test('settings of the calling shell do not leak into proofs', () => {
  process.env.MSYS_NO_PATHCONV = '1';
  process.env.PYTHONUTF8 = '1';
  const env = cleanEnv({ URL: 'u' });
  assert.equal(env.MSYS_NO_PATHCONV, undefined);
  assert.equal(env.PYTHONUTF8, undefined);
  assert.equal(env.URL, 'u');
});

test('store aliases are told apart from a real Python', () => {
  assert.ok(isStoreAlias('C:\\Users\\me\\AppData\\Local\\Microsoft\\WindowsApps\\python3.exe'));
  assert.ok(!isStoreAlias('C:\\Python314\\python.exe'));
});

test('doctor warns about what is wrong and stays silent about what is fine', () => {
  const good = { shells: { bash: 'b' }, build: 26100, ps51: '5.1', ps7: '7.6', git: '2.56', node: '24', python: '3.14', pyUtf8: true, acp: 65001, oem: 65001, policy: 'RemoteSigned', longPaths: true, devMode: true, storeStub: null };
  const config = (values) => (name) => values[name] ?? null;
  const text = (known, values) => doctor(known, config(values)).map(({ level, what }) => `${level} ${what}`).join('\n');
  const fine = text(good, { 'core.longpaths': 'true', 'core.autocrlf': 'input' });
  assert.doesNotMatch(fine, /autocrlf|longpaths|policy|placeholder|code page|Developer|Long paths/);
  const bad = text({ ...good, policy: 'Restricted', storeStub: 'C:\\WindowsApps\\python3.exe', longPaths: false, devMode: false, oem: 866, acp: 1251, pyUtf8: false }, { 'core.autocrlf': 'true' });
  for (const expected of [/warn .*Restricted/, /warn .*python3/, /autocrlf is true/, /longpaths is not set/, /Developer Mode is off/, /code page 866/]) assert.match(bad, expected);
});
