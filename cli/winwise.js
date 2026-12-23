#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { doctor, facts, groups, proofs, renderGroup, stepsOf, verify, versions } from '../src/index.js';

const USAGE = `winwise - what goes wrong when agents run commands on Windows, with proofs

Usage:
  winwise list [words]         traps, filtered by words
  winwise show <name>          one trap: the wrong command, the result, the command to use
  winwise verify [names]       run the proofs on this PC and print a table
  winwise doctor               look at this PC (read-only) and explain what to watch for
  winwise docs [--write]       check the reference files against the proofs, or rewrite them

Options:
  --jobs <n>     verify: proofs at the same time (default 4)
  --record       verify: save versions and results in src/tested.json (for contributors)
  --json         data output (list, verify, doctor)
  --version, --help

Proofs run in new temporary folders and remove them. They change no setting, and stop only processes they started.

Exit codes: 0 ok, 1 a proof failed, a named proof could not run, or files are out of date, 2 bad usage.
`;

const testedFile = new URL('../src/tested.json', import.meta.url);
const readTested = () => JSON.parse(readFileSync(testedFile, 'utf8'));
const json = (value) => console.log(JSON.stringify(value, null, 2));
const plain = (text) => text.replaceAll('`', '');

/** Proofs by name, or null after a message when a name is unknown. */
function select(names) {
  const unknown = names.find((name) => !proofs.some((proof) => proof.id === name));
  if (unknown) { console.error(`Unknown name: ${unknown}. See winwise list.`); return null; }
  return names.length ? proofs.filter((proof) => names.includes(proof.id)) : proofs;
}

function runList(words, asJson) {
  const found = proofs.filter((proof) => words.every((word) => JSON.stringify([proof.id, proof.topic, proof.group, proof.claim]).toLowerCase().includes(word.toLowerCase())));
  if (asJson) json(found.map(({ id, group, topic, claim }) => ({ id, group, topic, claim })));
  else if (!found.length) console.log('Nothing matches.');
  else for (const { id, claim } of found) console.log(`${id.padEnd(24)} ${plain(claim)}`);
  return 0;
}

function runShow(names) {
  const chosen = names.length ? select(names) : null;
  if (!chosen) { if (!names.length) process.stderr.write(USAGE); return 2; }
  for (const proof of chosen) {
    console.log(`${proof.id}\n${plain(proof.claim)}\n`);
    for (const step of stepsOf(proof)) {
      console.log(`${step.as === 'wrong' ? 'Wrong' : 'Use'} (${step.shell}):\n${step.run.replace(/^/gm, '    ')}`);
      if (step.see) console.log(`  -> ${plain(step.see)}`);
      if (step.note) console.log(`  ${plain(step.note)}`);
      console.log('');
    }
  }
  return 0;
}

function printFailure({ id, steps }) {
  console.log(`\n${id}`);
  for (const step of steps.filter((s) => !s.pass)) {
    console.log(`  ${step.as} step did not behave as described: exit code ${step.code}`);
    for (const [name, text] of [['command', step.run], ['stdout', step.out], ['stderr', step.err]]) if (text) console.log(`  ${name}: ${text.trim().slice(0, 600).replaceAll('\n', '\n    ')}`);
  }
}

async function runVerify(names, { jobs, json: asJson, record }) {
  const count = Number(jobs);
  if (!Number.isInteger(count) || count < 1) { console.error('--jobs must be a whole number above 0.'); return 2; }
  if (record && (names.length || process.platform !== 'win32')) { console.error('--record needs Windows and all proofs.'); return 2; }
  const chosen = select(names);
  if (!chosen) return 2;
  const print = ({ id, status, reason }) => console.log(`${status.padEnd(8)} ${id.padEnd(24)} ${reason ?? plain(proofs.find((proof) => proof.id === id).claim).slice(0, 90)}`);
  const results = await verify(chosen, { jobs: count, onResult: asJson ? undefined : print });
  const known = facts();
  const failed = results.filter((result) => result.status === 'FAIL');
  const notRun = results.filter((result) => result.status === 'not run');
  if (record) writeFileSync(testedFile, `${JSON.stringify({ date: new Date().toISOString().slice(0, 10), versions: versions(known), results: results.map(({ id, status, reason }) => ({ id, status, reason })) }, null, 2)}\n`);
  if (asJson) json({ versions: versions(known), results });
  else {
    failed.forEach(printFailure);
    console.log(`\n${results.length - failed.length - notRun.length} proved, ${failed.length} failed, ${notRun.length} not run`);
  }
  return failed.length || (names.length && notRun.length) ? 1 : 0;
}

function runDoctor(asJson) {
  if (process.platform !== 'win32') { console.error('doctor looks at Windows; this is another system.'); return 2; }
  const found = doctor();
  if (asJson) json(found);
  else for (const { level, what, why } of found) console.log(`${level.padEnd(5)} ${what}${why ? `\n      ${why}` : ''}`);
  return 0;
}

function runDocs(write) {
  const tested = readTested();
  const stale = groups.filter((group) => {
    const file = new URL(`../skills/winwise/references/${group.id}.md`, import.meta.url);
    const text = renderGroup(group, tested);
    let current = '';
    try { current = readFileSync(file, 'utf8').replaceAll('\r\n', '\n'); } catch { /* not written yet */ }
    if (write && current !== text) writeFileSync(file, text);
    return current !== text;
  }).map((group) => `${group.id}.md`);
  console.log(stale.length ? `${write ? 'Rewrote' : 'Out of date'}: ${stale.join(', ')}` : 'Reference files match the proofs.');
  return stale.length && !write ? 1 : 0;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      jobs: { type: 'string', default: '4' }, record: { type: 'boolean' }, write: { type: 'boolean' }, json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  const [verb, ...rest] = positionals;
  if (values.version) { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version); return 0; }
  if (values.help) { process.stdout.write(USAGE); return 0; }
  if (verb === 'list') return runList(rest, values.json);
  if (verb === 'show') return runShow(rest);
  if (verb === 'verify') return runVerify(rest, values);
  if (verb === 'doctor' && !rest.length) return runDoctor(values.json);
  if (verb === 'docs' && !rest.length) return runDocs(values.write);
  process.stderr.write(USAGE);
  return 2;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error.code?.startsWith('ERR_PARSE_ARGS') ? `${error.message}\n\n${USAGE}` : error);
  process.exitCode = 2;
}
