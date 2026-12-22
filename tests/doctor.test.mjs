import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const sample = path.join(root, 'examples', 'sample-workspace');

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'orbex-doctor-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, '.orbex-workspace'), 'key: DEMO\n');
  return dir;
}

function run(cwd, args, { workspace = '', script = 'doctor' } = {}) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', script + '.mjs'), ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, ORBEX_WORKSPACE: workspace },
  });
  assert.ifError(result.error);
  return result;
}

function report(cwd, args, status = 0, options) {
  const r = run(cwd, [...args, '--json'], options);
  assert.equal(r.status, status, r.stderr + r.stdout);
  return JSON.parse(r.stdout);
}

test('lifecycle is optional and follows linked skills in declared order', (t) => {
  const dir = fixture(t);
  const only = ['--only', 'lifecycle'];
  assert.equal(report(dir, only).ok, true);
  const skills = path.join(dir, '.claude', 'skills');
  mkdirSync(path.join(skills, 'local'), { recursive: true });
  writeFileSync(path.join(skills, 'local', 'SKILL.md'), '---\ndescription: Demo\n---\n');
  symlinkSync('local', path.join(skills, 'linked'), 'dir');
  writeFileSync(path.join(dir, '.orbex-workspace'), 'key: DEMO\nlifecycle: local, linked, \n');
  assert.deepEqual(report(dir, only).checks.map(c => c.id), ['lifecycle']);
  const help = report(dir, [], 0, { script: 'help' });
  assert.deepEqual(help.lifecycle.map(s => s.name), ['local', 'linked']);
  assert.deepEqual(help.warnings, []);
});

test('report every typo, dangling link and missing or invalid SKILL.md', (t) => {
  const dir = fixture(t);
  const skills = path.join(dir, '.claude', 'skills');
  mkdirSync(path.join(skills, 'empty'), { recursive: true });
  mkdirSync(path.join(skills, 'invalid', 'SKILL.md'), { recursive: true });
  symlinkSync('missing', path.join(skills, 'broken'), 'dir');
  const names = ['typo', 'broken', 'empty', 'invalid'];
  writeFileSync(path.join(dir, '.orbex-workspace'), 'key: DEMO\nlifecycle: ' + names.join(', '));
  for (const args of [['--only', 'lifecycle'], ['--data-only']]) {
    const result = report(dir, args, 1);
    const errors = result.checks.find(c => c.id === 'lifecycle').findings;
    assert.equal(errors.length, names.length);
    for (const name of names) assert.ok(errors.some(e => e.includes('.claude/skills/' + name + '/SKILL.md')));
  }
  const help = report(dir, [], 0, { script: 'help' });
  assert.ok(help.warnings.some(w => w.includes('typo')));
});

test('sample data passes from the parent and from inside the sample', () => {
  const args = ['--data-only'];
  const parent = report(root, args, 0, { workspace: 'examples/sample-workspace' });
  const nested = report(sample, args);
  assert.equal(parent.repo, nested.repo);
  assert.equal(parent.mode, 'data-only');
  assert.deepEqual(parent.checks, nested.checks);
  assert.deepEqual(parent.checks.map(c => c.id).sort(),
    ['backlog', 'frontmatter', 'inbox', 'index', 'lifecycle', 'memory-index', 'memory-volatility', 'paths']);
  assert.deepEqual(parent.skipped.slice().sort(), ['codex-skills', 'hooks', 'machinery', 'memory-slug', 'symlinks']);
  const text = run(sample, args).stdout;
  assert.match(text, /DATA ONLY/);
  assert.match(text, /skipped: .*hooks/);
});

test('full doctor stays strict and keeps the normal JSON contract', () => {
  const result = report(sample, [], 1);
  assert.equal(result.ok, false);
  assert.ok(!('mode' in result || 'skipped' in result));
  for (const id of ['hooks', 'index', 'symlinks']) {
    assert.ok(result.checks.find(c => c.id === id).findings.length);
  }
});

test('data-only rejects wiring checks and allows one data check', () => {
  const args = ['--data-only', '--only'];
  const r = run(sample, [...args, 'hooks']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /hooks.*--data-only/);
  assert.equal(run(sample, args).status, 2);
  assert.equal(run(sample, [...args, 'index', '--only', 'hooks']).status, 2);
  assert.deepEqual(report(sample, [...args, 'index']).checks.map(c => c.id), ['index']);
});

test('the parent builder checks the selected data without rewriting it', (t) => {
  const dir = fixture(t);
  cpSync(sample, dir, { recursive: true });
  const index = path.join(dir, 'projects', 'README.md');
  writeFileSync(index, 'stale');
  const result = report(root, ['--data-only'], 1, { workspace: dir });
  assert.ok(result.checks.find(c => c.id === 'index').findings.length);
  assert.equal(readFileSync(index, 'utf8'), 'stale');
  const plan = path.join(dir, 'projects', 'DEMO-1', 'plan.md');
  writeFileSync(plan, readFileSync(plan, 'utf8').replace(/^status: .+$/m, 'status: invalid'));
  assert.ok(report(dir, ['--data-only', '--only', 'frontmatter'], 1).findings);
});
