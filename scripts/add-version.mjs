// Adds a forum version to the theme builder: npm run add-version [-- 4.2.4]
// Without a version the latest theme kit on npm is used.

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const run = (command, options) => execSync(command, { cwd: root, encoding: 'utf8', ...options });

const version = process.argv[2] ?? run('npm view @yafnet/theme-kit version').trim();

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error(`"${version}" is not a version, e.g. 4.2.4`);
}

const name = `theme-kit-${version}`;
const { dependencies } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

if (Object.hasOwn(dependencies, name)) {
  console.log(`The theme builder has the version ${version} already.`);
} else {
  run(`npm install --save-exact ${name}@npm:@yafnet/theme-kit@${version}`, { stdio: 'inherit' });
}

// also for a version that was added before, its tests could have failed
run('npm run prepare', { stdio: 'inherit' });
run('npm test', { stdio: 'inherit' });

console.log(`\nThe theme kit ${version} is ready. Commit and push the changes, if there are any, to publish it.`);
