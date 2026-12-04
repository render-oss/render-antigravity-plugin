import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const manifest = JSON.parse(readFileSync('plugin.json', 'utf8'));
const plugins: { name: string; version: string; enabled: boolean; skills: string[]; mcpServers: unknown[] }[] =
  JSON.parse(readFileSync(process.argv[2], 'utf8'));
const matches = plugins.filter(plugin => plugin.name === manifest.name);
assert.equal(matches.length, 1);
const [installed] = matches;
assert.equal(installed.version, manifest.version);
assert.equal(installed.enabled, true);
const expected = readdirSync('skills').filter(name => existsSync(join('skills', name, 'SKILL.md'))).sort();
assert.deepEqual(installed.skills.toSorted(), expected);
assert.equal(installed.mcpServers.length, 1);
console.log(`Verified ${installed.name} ${installed.version} with ${expected.length} installed skills.`);
