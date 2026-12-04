import { lstatSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const root = dirname(import.meta.dirname);

export function run(command: (args: string[]) => void) {
  try {
    command(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

// Never follow directory symlinks when validating or collecting release files.
export function* filesIn(directory: string): Generator<string> {
  const stat = lstatSync(directory);
  if (stat.isSymbolicLink()) throw new Error(`Symbolic link in plugin payload: ${directory}`);
  if (!stat.isDirectory()) throw new Error(`Expected directory: ${directory}`);
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name);
    const entry = lstatSync(path);
    if (entry.isDirectory()) yield* filesIn(path);
    else if (entry.isFile()) yield path;
    else throw new Error(`Expected regular file in plugin payload: ${path}`);
  }
}

export function checkSharedDirectory(plugin: string) {
  for (const name of ['shared', 'shared/references']) {
    if (lstatSync(join(plugin, name), { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error(`Symbolic link in ${name}`);
    }
  }
}
