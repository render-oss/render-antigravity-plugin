import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { parseDocument } from 'yaml';
import { checkSharedDirectory, filesIn, root } from './cli.ts';

function checkFrontmatter(directory: string) {
  const file = join(directory, 'SKILL.md');
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(readFileSync(file, 'utf8'));
  if (!header) throw new Error(file + ': missing YAML frontmatter');
  const doc = parseDocument(header[1]);
  if (doc.errors.length || doc.warnings.length) {
    throw new Error(file + ': ' + (doc.errors[0] ?? doc.warnings[0]).message);
  }
  const fields = doc.toJS({ maxAliasCount: 0 });
  const name = basename(directory);
  if (fields?.name !== name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) {
    throw new Error(file + ': frontmatter name must match its lowercase, kebab-case folder name (up to 64 characters)');
  }
  const description = fields.description;
  if (typeof description !== 'string' || !description.trim() || [...description.trim()].length > 1024) {
    throw new Error(file + ': expected a description of 1 to 1024 characters');
  }
}

function checkLinks(roots: string[], file: string) {
  function checkTarget(target: string, line: number) {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(target)) return;
    const path = target.split(/[?#]/, 1)[0];
    if (!path) return;
    const location = file + ':' + line;
    // Unescaped literal percent signs are valid in existing local filenames.
    const decoded = decodeURIComponent(path.replace(/%(?![\da-f]{2})/gi, '%25'));
    const destination = resolve(dirname(file), decoded);
    if (!existsSync(destination)) throw new Error(location + ': missing local link target: ' + target);
    const resolved = realpathSync(destination);
    if (!roots.some(root => resolved === root || resolved.startsWith(root + sep))) {
      throw new Error(location + ': link escapes the bundled skills: ' + target);
    }
  }

  let fence: string | undefined;
  for (const [index, line] of readFileSync(file, 'utf8').split('\n').entries()) {
    const marker = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = undefined;
      continue;
    }
    if (marker) { fence = marker; continue; }
    for (const match of line.matchAll(/\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["'][^)]*["'])?\s*\)/g)) {
      checkTarget(match[1] ?? match[2], index + 1);
    }
    if (basename(file) === 'SKILL.md') {
      for (const match of line.matchAll(/\x60((?:references|assets|fixtures|scripts|(?:\.\.\/)+shared\/references)\/[\w./#%-]+)\x60/g)) {
        checkTarget(match[1], index + 1);
      }
    }
  }
}

export function checkSkills(directory: string) {
  const skills = realpathSync(directory);
  const plugin = dirname(skills);
  checkSharedDirectory(plugin);
  const references = join(plugin, 'shared/references');
  const roots = [skills];
  if (existsSync(references)) {
    roots.push(references);
    for (const file of filesIn(references)) if (file.endsWith('.md')) checkLinks(roots, file);
  }
  const names = readdirSync(skills).sort();
  if (!names.length) throw new Error(skills + ': no skills found');
  for (const name of names) {
    const skill = join(skills, name);
    for (const file of filesIn(skill)) if (file.endsWith('.md')) checkLinks(roots, file);
    checkFrontmatter(skill);
  }
  return names.length;
}

export function main(args: string[]) {
  if (args.length > 1) throw new Error('Usage: tools/check-skills [SKILLS_DIRECTORY]');
  const count = checkSkills(args[0] ?? join(root, 'skills'));
  console.log('Validated ' + count + ' skills and their local references.');
}
