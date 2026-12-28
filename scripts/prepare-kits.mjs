// Writes the theme kits (npm package @yafnet/theme-kit, one version per forum version) to public/kits.
// To add a forum version add another alias to package.json:
//   npm install theme-kit-4.2.4@npm:@yafnet/theme-kit@4.2.4

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'public', 'kits');
const { dependencies } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const read = file => {
  const text = fs.readFileSync(file, 'utf8');

  // some files start with a byte order mark
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
};

const readJson = file => JSON.parse(read(file));

function addScss(files, folder, prefix) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      addScss(files, path.join(folder, entry.name), `${prefix}${entry.name}/`);
    } else if (entry.name.endsWith('.scss') && entry.name !== 'bootstrap-email.scss') {
      files[prefix + entry.name] = read(path.join(folder, entry.name));
    }
  }
}

fs.rmSync(out, { recursive: true, force: true });

const versions = [];

for (const [name, spec] of Object.entries(dependencies)) {
  if (!spec.includes('@yafnet/theme-kit@')) {
    continue;
  }

  const kit = path.join(root, 'node_modules', name);
  const { version } = readJson(path.join(kit, 'package.json'));
  const bootstrap = path.dirname(createRequire(path.join(kit, 'package.json')).resolve('bootstrap/package.json'));
  const files = {};
  const themes = {};

  addScss(files, path.join(bootstrap, 'scss'), 'bootstrap/scss/');
  addScss(files, path.join(kit, 'scss'), '');
  addScss(files, path.join(kit, 'themes'), 'themes/');

  const emailFolder = path.join(out, version, 'email');
  fs.mkdirSync(emailFolder, { recursive: true });

  for (const theme of fs.readdirSync(path.join(kit, 'themes'))) {
    const license = path.join(kit, 'themes', theme, 'LICENSE.md');

    themes[theme] = { license: fs.existsSync(license) ? read(license) : null };

    const email = path.join(kit, 'email', 'prebuilt', theme);

    fs.writeFileSync(
      path.join(emailFolder, `${theme}.json`),
      JSON.stringify(Object.fromEntries(fs.readdirSync(email).map(file => [file, read(path.join(email, file))]))));
  }

  fs.writeFileSync(path.join(out, version, 'kit.json'), JSON.stringify({ version, themes, files }));
  versions.push(version);
}

if (versions.length === 0) {
  throw new Error('package.json has no theme kit');
}

versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(versions));

console.log(`theme kits: ${versions.join(', ')}`);
