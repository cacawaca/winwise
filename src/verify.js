import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { facts } from './facts.js';
import { SHELL_NAMES, cleanEnv, killTree, runIn } from './shells.js';

const list = (value) => (value === undefined ? [] : [value].flat());
export const stepsOf = (proof) => [...list(proof.wrong).map((step) => ({ as: 'wrong', ...step })), ...list(proof.right).map((step) => ({ as: 'right', ...step }))];

/** Why a proof cannot run on this PC, or null. */
export function whyNot(proof, known) {
  if (process.platform !== 'win32') return 'needs Windows';
  const missing = [...stepsOf(proof).map((step) => step.shell), ...(proof.needs ?? [])].find((shell) => !known.shells[shell]);
  if (missing) return `${SHELL_NAMES[missing]} not found`;
  return proof.when?.(known) || null;
}

/** A temporary folder with the few helpers that proofs use. */
function workspace(env) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'winwise-')));
  const children = [];
  const at = (path) => join(dir, path);
  return {
    dir, env,
    read: (path) => readFileSync(at(path)),
    has: (path) => existsSync(at(path)),
    list: () => readdirSync(dir),
    mkdir: (path) => { mkdirSync(at(path), { recursive: true }); },
    write: (path, text) => { mkdirSync(dirname(at(path)), { recursive: true }); writeFileSync(at(path), text); },
    copyNode: (path) => copyFileSync(process.execPath, at(path)),
    run: (command) => {
      const result = spawnSync(process.env.ComSpec, ['/d', '/s', '/c', `"${command}"`], { cwd: dir, env: cleanEnv(), windowsHide: true, windowsVerbatimArguments: true, encoding: 'utf8' });
      if (result.status !== 0) throw new Error(`setup failed: ${command}\n${result.stderr}`);
    },
    background: (code, { cwd = '.', exe } = {}) => new Promise((ready, fail) => {
      const child = spawn(exe ? at(exe) : process.execPath, ['-e', `console.log(1); ${code}`], { cwd: at(cwd), env: cleanEnv(), windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      children.push(child);
      env.CHILD_PID = String(child.pid);
      child.stdout.once('data', ready);
      child.once('error', fail);
    }),
    cleanup: async () => {
      for (const child of children) if (child.exitCode === null) killTree(child.pid);
      for (let i = 0; ; i++) {
        try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); return; } catch (error) {
          if (i === 5) throw new Error(`could not remove ${dir}: ${error.code}`);
          await new Promise((done) => setTimeout(done, 300));
        }
      }
    },
  };
}

async function runProof(proof, known, env) {
  const space = workspace({ ...env });
  const steps = [];
  try {
    await proof.setup?.(space);
    for (const { ok, run, shell, as, setup, env: extra } of stepsOf(proof)) {
      await setup?.(space);
      const result = await runIn(shell, run, { cwd: space.dir, env: { ...space.env, ...extra } });
      steps.push({ as, shell, run, pass: !result.timedOut && Boolean(ok(result, space)), code: result.code, out: result.out, err: result.err });
    }
  } catch (error) {
    steps.push({ as: 'setup', pass: false, code: null, out: '', err: error.message });
  } finally {
    await space.cleanup();
  }
  return { id: proof.id, status: steps.every((step) => step.pass) ? 'ok' : 'FAIL', steps };
}

/** Runs proofs, a few at a time. Each result is { id, status: 'ok' | 'FAIL' | 'not run', reason?, steps? }. */
export async function verify(proofs, { jobs = 4, onResult = () => {} } = {}) {
  const known = facts();
  const results = proofs.map((proof) => ({ id: proof.id, status: 'not run', reason: whyNot(proof, known) }));
  const queue = proofs.map((proof, index) => ({ proof, index })).filter(({ index }) => !results[index].reason);
  results.filter((result) => result.reason).forEach(onResult);
  if (!queue.length) return results;

  const server = createServer((request, response) => { response.setHeader('content-type', 'text/html'); response.end('<p>hi</p>'); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const env = { URL: `http://127.0.0.1:${server.address().port}/`, BASH_EXE: known.shells.bash ?? '', STORE_STUB: known.storeStub ?? '' };
  const work = async () => {
    for (let next; (next = queue.shift());) onResult(results[next.index] = await runProof(next.proof, known, env));
  };
  await Promise.all(Array.from({ length: jobs }, work));
  server.close();
  server.closeAllConnections();
  return results;
}
