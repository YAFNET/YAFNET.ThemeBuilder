// Imports the pages of the preview. They are saved by the mockup generator of YAF.NET:
//   YAF_MOCKUP_PAGES=<folder> dotnet test Tests/YAFNET.Tests.UITests --filter Category=Mockup
//   node scripts/import-preview.mjs <folder>

import fs from 'node:fs';
import path from 'node:path';

const source = process.argv[2];

if (!source) {
  throw new Error('Usage: node scripts/import-preview.mjs <folder>');
}

const destination = path.resolve(import.meta.dirname, '..', 'public', 'preview');

for (const file of fs.readdirSync(source)) {
  if (!/\.(html|css|woff2)$/.test(file)) {
    continue;
  }

  if (file === 'forum.min.css') {
    // the fonts are in the same folder
    const css = fs.readFileSync(path.join(source, file), 'utf8').replace(/(\.\.\/)+webfonts\//g, '');

    fs.writeFileSync(path.join(destination, file), css);
  } else {
    fs.copyFileSync(path.join(source, file), path.join(destination, file));
  }

  console.log(file);
}
