import { execFileSync, spawnSync } from 'node:child_process';
import { closeSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import locks from 'fs-native-extensions';
import { checkSkills } from './check-skills.ts';
import { checkSharedDirectory, root } from './cli.ts';

const payload = ['skills', 'shared/references', 'LICENSE'];
const lockfile = 'upstream-skills.lock';
const upstream = 'https://github.com/render-oss/skills.git';
const fullSha = /^[a-f0-9]{40}$/;
const usage = 'Usage: tools/sync-skills [FULL_COMMIT_SHA] [--source PATH] [--check]';

function stageRevision(temp: string, source: string, sha: string) {
  const checkout = join(temp, 'checkout');
  const staged = join(temp, 'staged');
  mkdirSync(checkout, { recursive: true });
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: checkout, stdio: 'inherit' });
  git('init', '--quiet');
  git('fetch', '--quiet', '--no-tags', '--depth=1', source, sha);
  git('checkout', '--quiet', sha, '--', 'LICENSE', 'skills');

  if (!lstatSync(join(checkout, 'LICENSE')).isFile()) throw new Error('Expected upstream LICENSE to be a regular file');
  const skills = join(checkout, 'skills');
  if (!lstatSync(skills).isDirectory()) throw new Error('Expected upstream skills to be a directory');
  mkdirSync(join(staged, 'skills'), { recursive: true });
  for (const entry of readdirSync(skills, { withFileTypes: true })) {
    const directory = join(skills, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Symbolic link in upstream skills: ' + directory);
    if (entry.isDirectory() && existsSync(join(directory, 'SKILL.md'))) {
      renameSync(directory, join(staged, 'skills', entry.name));
    }
  }
  renameSync(join(checkout, 'LICENSE'), join(staged, 'LICENSE'));
  writeFileSync(join(staged, lockfile), sha + '\n');
  checkSkills(join(staged, 'skills'));
  const exporter = join(root, 'scripts/share-references.ts');
  if (existsSync(exporter)) {
    execFileSync(process.execPath, [exporter, staged], { stdio: 'inherit' });
    checkSkills(join(staged, 'skills'));
  }
  return staged;
}

function matchesPayload(staged: string) {
  return payload.every(name => {
    const current = join(root, name);
    const candidate = join(staged, name);
    if (!existsSync(current) || !existsSync(candidate)) {
      return name === 'shared/references' && !existsSync(current) && !existsSync(candidate);
    }
    const result = spawnSync('git', ['-c', 'core.fileMode=true', 'diff', '--no-index', '--quiet',
      '--no-ext-diff', '--no-textconv', '--', current, candidate], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status === 1) return false;
    if (result.status !== 0) throw new Error('Cannot compare ' + name);
    return true;
  });
}

function install(staged: string, temp: string) {
  const backups: string[] = [];
  const installed: string[] = [];
  const previous = join(temp, 'previous');
  try {
    for (const name of payload) {
      const current = join(root, name);
      if (lstatSync(current, { throwIfNoEntry: false })) {
        mkdirSync(dirname(join(previous, name)), { recursive: true });
        renameSync(current, join(previous, name));
        backups.push(name);
      }
      if (existsSync(join(staged, name))) {
        mkdirSync(dirname(current), { recursive: true });
        renameSync(join(staged, name), current);
        installed.push(name);
      }
    }
    renameSync(join(staged, lockfile), join(root, lockfile));
  } catch (error) {
    for (const name of installed.reverse()) renameSync(join(root, name), join(staged, name));
    for (const name of backups.reverse()) renameSync(join(previous, name), join(root, name));
    throw error;
  }
}

export function main(args: string[]) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
    source: { type: 'string' }, check: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) { console.log(usage); return; }
  if (positionals.length > 1) throw new Error(usage);
  const source = values.source === undefined ? upstream : realpathSync(values.source);
  // Lock a stable inode that the importer never replaces. Closing it releases the OS lock, even on exit.
  const fd = openSync(join(root, 'tools/sync-skills'), values.check ? 'r' : 'r+');
  try {
    locks.waitForLockSync(fd, { shared: values.check });
    checkSharedDirectory(root);
    const pin = join(root, lockfile);
    const previous = existsSync(pin) ? readFileSync(pin, 'utf8').trim() : undefined;
    const sha = positionals[0] ?? previous;
    if (!sha || !fullSha.test(sha)) throw new Error('Expected a full 40-character Git commit SHA');
    const temp = mkdtempSync(resolve(values.check ? tmpdir() : root, '.sync-skills-'));
    try {
      const staged = stageRevision(temp, source, sha);
      // Keep the old pin for an unrelated upstream change only if it reproduces the installed files.
      if (matchesPayload(staged) && (sha === previous ||
          (previous && fullSha.test(previous) && matchesPayload(stageRevision(join(temp, 'pinned'), source, previous))))) {
        console.log('Skills and license already match ' + sha + '.');
        return;
      }
      if (values.check) throw new Error('Vendored skills or LICENSE differ from ' + sha + '. Run tools/sync-skills to regenerate.');
      install(staged, temp);
      console.log('Synced skills and license from render-oss/skills@' + sha + '.');
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  } finally {
    closeSync(fd);
  }
}
