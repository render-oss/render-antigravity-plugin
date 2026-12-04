import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { unzipSync, zipSync, type Zippable } from 'fflate';
import { checkSkills } from './check-skills.ts';
import { filesIn, root } from './cli.ts';

const rootFiles = ['plugin.json', 'mcp_config.json', 'README.md', 'LICENSE'];
const componentDirs = ['assets', 'skills', 'shared/references'];

function inventory(path: string) {
  const result = spawnSync('agy', ['plugin', 'validate', '--strict', '--json', path], { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stdout.trim() || result.stderr.trim() || 'Validation failed for ' + path);
  return JSON.parse(result.stdout).components as Record<string, number>;
}

function bundle() {
  const paths = rootFiles.map(name => join(root, name));
  for (const name of componentDirs) {
    const dir = join(root, name);
    if (name === 'shared/references' && !existsSync(dir)) continue;
    paths.push(...filesIn(dir));
  }
  const entries: Zippable = Object.create(null);
  for (const path of paths) {
    const stat = lstatSync(path);
    if (!stat.isFile()) throw new Error('Expected regular file at ' + path);
    const mode = stat.mode & 0o111 ? 0o100755 : 0o100644;
    entries[relative(root, path).split(sep).join('/')] = [readFileSync(path), { os: 3, attrs: mode << 16 }];
  }
  return zipSync(entries, { mtime: new Date(1980, 0, 1), level: 6 });
}

// Resolve existing parent symlinks even when the output directory has not been created.
function destination(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  return join(destination(dirname(path)), basename(path));
}

export function main(args: string[]) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { console.log('Usage: tools/package-plugin OUTPUT.zip'); return; }
  if (args.length !== 1) throw new Error('Usage: tools/package-plugin OUTPUT.zip');
  const output = resolve(args[0]);
  const canonical = destination(output);
  if (extname(output) !== '.zip' || componentDirs.some(name => canonical.startsWith(join(root, name) + sep))) {
    throw new Error('Choose a .zip destination outside the bundled assets and skills.');
  }
  const count = checkSkills(join(root, 'skills'));
  const components = inventory(root);
  if (components.skills !== count || components.mcpServers !== 1) throw new Error('Unexpected component inventory: ' + JSON.stringify(components));

  mkdirSync(dirname(output), { recursive: true });
  const temp = mkdtempSync(join(dirname(output), '.package-plugin-'));
  try {
    const candidate = join(temp, 'render-plugin.zip');
    writeFileSync(candidate, bundle());
    if (!isDeepStrictEqual(inventory(candidate), components)) throw new Error('ZIP component inventory differs from the source plugin');
    const extracted = join(temp, 'extracted');
    // Entries come exclusively from the allowlisted checkout files collected above.
    for (const [name, contents] of Object.entries(unzipSync(readFileSync(candidate)))) {
      const file = join(extracted, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, contents);
    }
    checkSkills(join(extracted, 'skills'));
    renameSync(candidate, output);
    console.log(`Validated ${output} with ${count} skills and one MCP server.`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
