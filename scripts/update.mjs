// Updates the theme builder to the latest forum version: npm run update
// 1. adds the theme kit and builds all its themes as a test (add-version.mjs)
// 2. saves the pages of the preview with the mockup generator of YAF.NET (needs Docker and the .NET SDK)
// It can be run again after an error, finished steps are kept.
// YAF.NET is expected in a folder next to this one, or in the folder of the YAFNET_DIR environment variable.

import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const generator = path.join('yafsrc', 'Tests', 'YAFNET.Tests.UITests');
const pages = ['index', 'forum', 'topic', 'settings'];

const runScript = (name, ...args) =>
  execFileSync(process.execPath, [path.join(root, 'scripts', name), ...args], { cwd: root, stdio: 'inherit' });

/** Gets the forum version in the footer of a saved page. */
function pageVersion(folder, page) {
  const file = path.join(folder, `${page}.html`);

  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').match(/Powered by YAF\.NET (\d+\.\d+\.\d+)/)?.[1] : undefined;
}

const hasPages = (folder, version) => pages.every(page => pageVersion(folder, page) === version);

/** Finds the source of the forum, it must have the version of the theme kit. */
function findForum(version) {
  const parent = path.dirname(root);
  const folders = process.env.YAFNET_DIR
    ? [path.resolve(process.env.YAFNET_DIR)]
    : fs.readdirSync(parent).map(name => path.join(parent, name));

  const found = folders
    .filter(folder => fs.existsSync(path.join(folder, generator)))
    .map(folder => {
      const props = fs.readFileSync(path.join(folder, 'yafsrc', 'Directory.Build.props'), 'utf8');

      return { folder, version: props.match(/<Version>(.+?)<\/Version>/)?.[1] };
    });

  const forum = found.find(entry => entry.version === version);

  if (!forum) {
    throw new Error(found.length === 0
      ? `The source of YAF.NET was not found in ${folders.length === 1 ? folders[0] : parent}. Set YAFNET_DIR to its folder.`
      : `The pages of the preview need YAF.NET ${version}, found: ${found.map(f => `${f.version} in ${f.folder}`).join(', ')}.`);
  }

  return forum.folder;
}

function updatePreview(version) {
  const forum = findForum(version);

  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
  } catch {
    throw new Error('Docker is not running, the pages of the preview are saved from a forum in Docker.');
  }

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'yaf-preview-'));

  try {
    console.log(`\nSaving the pages of the preview from ${forum}, this takes some minutes.`);

    execFileSync('dotnet', ['test', path.join('Tests', 'YAFNET.Tests.UITests'), '--filter', 'Category=Mockup'], {
      cwd: path.join(forum, 'yafsrc'),
      env: { ...process.env, YAF_MOCKUP_PAGES: folder },
      stdio: 'inherit'
    });

    if (!hasPages(folder, version) || !fs.existsSync(path.join(folder, 'forum.min.css'))) {
      throw new Error(`The mockup generator did not save all pages of YAF.NET ${version}, the preview was not changed.`);
    }

    runScript('import-preview.mjs', folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

try {
  const version = execSync('npm view @yafnet/theme-kit version', { cwd: root, encoding: 'utf8' }).trim();

  runScript('add-version.mjs', version);

  const preview = path.join(root, 'public', 'preview');

  if (hasPages(preview, version)) {
    console.log(`The preview has the pages of ${version} already.`);
  } else {
    updatePreview(version);
  }

  console.log(`\nThe theme builder is up to date with YAF.NET ${version}. Commit and push the changes, if there are any, to publish them.`);
} catch (error) {
  console.error(`\n${error.message}\nThe update is not complete, run it again after the problem is solved.`);
  process.exitCode = 1;
}
