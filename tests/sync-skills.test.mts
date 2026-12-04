import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import test from 'node:test';

const tools = resolve(import.meta.dirname, '../tools');

test('imports pinned skills, rejects broken updates, and recovers from drift', t => {
  const temp = mkdtempSync(join(tmpdir(), 'antigravity-sync-test-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const upstream = join(temp, 'upstream');
  const plugin = join(temp, 'plugin');
  mkdirSync(upstream);
  const localTools = join(plugin, 'tools');
  cpSync(tools, localTools, { recursive: true, filter: path => basename(path) !== 'node_modules' });
  symlinkSync(join(tools, 'node_modules'), join(localTools, 'node_modules'), 'dir');

  function git(...args: string[]) {
    return execFileSync('git', args, { cwd: upstream, encoding: 'utf8' }).trim();
  }
  function commit() {
    git('add', '-A');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'fixture');
    return git('rev-parse', 'HEAD');
  }
  function sync(args: string[], expected = 0) {
    const run = spawnSync(join(localTools, 'sync-skills'), ['--source', upstream, ...args], { encoding: 'utf8' });
    assert.equal(run.status, expected, run.stderr + run.stdout);
    return run.stderr;
  }
  const lock = join(plugin, 'upstream-skills.lock');
  const pin = () => readFileSync(lock, 'utf8').trim();
  git('init', '--quiet');
  writeFileSync(join(upstream, 'LICENSE'), 'Test license\n');
  const firstDir = join(upstream, 'skills/first');
  mkdirSync(join(firstDir, 'references'), { recursive: true });
  const instructions = '---\nname: first\ndescription: >\n  Test fixture.\n---\n[Guide](references/guide.md)\n';
  writeFileSync(join(firstDir, 'SKILL.md'), instructions);
  writeFileSync(join(firstDir, 'references/guide.md'), 'Guide\n');
  writeFileSync(join(firstDir, 'run'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(firstDir, 'run'), 0o755);
  const first = commit();
  sync([first]);
  sync(['--check']);
  assert.equal(pin(), first);
  assert.ok(statSync(join(plugin, 'skills/first/run')).mode & 0o100);

  writeFileSync(join(upstream, 'README.md'), 'Unrelated change\n');
  sync([commit()]);
  assert.equal(pin(), first);
  const secondDir = join(upstream, 'skills/second');
  renameSync(firstDir, secondDir);
  writeFileSync(join(secondDir, 'SKILL.md'), instructions.replace('name: first', 'name: second'));
  rmSync(join(secondDir, 'run'));
  const second = commit();
  sync([second]);
  assert.equal(pin(), second);
  assert.ok(!existsSync(join(plugin, 'skills/first')));
  assert.ok(!existsSync(join(plugin, 'skills/second/run')));
  writeFileSync(lock, first + '\n');
  sync([second]);
  assert.equal(pin(), second);

  rmSync(join(secondDir, 'references/guide.md'));
  assert.match(sync([commit()], 1), /missing local link target/);
  assert.equal(pin(), second);
  const installed = join(plugin, 'skills/second/references/guide.md');
  assert.ok(existsSync(installed));
  sync(['--check']);
  writeFileSync(installed, 'Drift\n');
  sync(['--check'], 1);
  sync([]);
  sync(['--check']);
});

test('accepts shared references and rejects escaped targets and symlinks', t => {
  const temp = mkdtempSync(join(tmpdir(), 'antigravity-links-test-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const dir = join(temp, 'skills/example');
  const references = join(temp, 'shared/references');
  mkdirSync(dir, { recursive: true });
  mkdirSync(references, { recursive: true });
  const prefix = '---\r\nname: example\r\ndescription: A fixture.\r\n---\r\n';
  const file = join(dir, 'SKILL.md');
  const check = () => spawnSync(join(tools, 'check-skills'), [join(temp, 'skills')], { encoding: 'utf8' });
  writeFileSync(join(references, 'two words.md'), 'Shared\n');
  writeFileSync(file, prefix + '[Reference](../../shared/references/two%20words.md)\n~~~md\n[Skip](no-such-file)\n~~~\n');
  assert.equal(check().status, 0);
  writeFileSync(file, prefix + '`../../shared/references/missing.md`\n');
  assert.match(check().stderr, /missing local link target/);
  writeFileSync(join(temp, 'outside'), 'outside\n');
  writeFileSync(file, prefix + '[Escape](../../outside)\n');
  assert.match(check().stderr, /escapes the bundled skills/);
  writeFileSync(file, prefix);
  symlinkSync(join(temp, 'outside'), join(references, 'link.md'));
  assert.equal(check().status, 1);
});
