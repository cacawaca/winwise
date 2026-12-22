import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { groups, proofs, renderGroup, stepsOf } from '../src/index.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const tested = JSON.parse(read('src/tested.json'));
const skill = read('skills/winwise/SKILL.md');
const ids = new Set(proofs.map((proof) => proof.id));

test('names are unique and every trap has a command to use', () => {
  assert.equal(ids.size, proofs.length);
  for (const proof of proofs) assert.ok(stepsOf(proof).some((step) => step.as === 'right'), proof.id);
});

test('every wrong command says what happens', () => {
  for (const proof of proofs) for (const step of stepsOf(proof)) if (step.as === 'wrong') assert.ok(step.see, proof.id);
});

test('the reference files are what the proofs generate', () => {
  for (const group of groups) assert.equal(read(`skills/winwise/references/${group.id}.md`), renderGroup(group, tested), `${group.id}.md: run npm run docs`);
});

test('tested.json covers every proof, and records no failure', () => {
  assert.deepEqual(tested.results.map((result) => result.id).sort(), [...ids].sort());
  assert.deepEqual(tested.results.filter((result) => result.status === 'FAIL'), []);
});

test('a proof that did not run on the test PC says so in the reference', () => {
  const shown = groups.map((group) => renderGroup(group, tested)).join('\n').split('Not proved on the test PC').length - 1;
  assert.equal(shown, tested.results.filter((result) => result.status !== 'ok').length);
});

test('SKILL.md is short, names only existing proofs, and leaves no trap out', () => {
  assert.ok(skill.split('\n').length < 200);
  const named = [...skill.replace(/`[^`\n]*`/g, '').matchAll(/\[([a-z0-9-]+(?:, [a-z0-9-]+)*)\](?!\()/g)].flatMap((match) => match[1].split(', '));
  assert.deepEqual(named.filter((name) => !ids.has(name)), []);
  assert.deepEqual([...ids].filter((id) => !named.includes(id)), []);
});
