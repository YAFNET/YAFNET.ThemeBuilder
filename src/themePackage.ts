import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import { parseSettings, type Settings } from './settings';

export interface ThemeInfo {
  name: string;
  version: string;
  description: string;
  author: string;
  homepage: string;
}

export interface Project {
  kit: string;
  base: string;
  webFont: boolean;
  settings: Settings;
  info: ThemeInfo;
}

const maxSize = 10 * 1024 * 1024;
const text = (value: unknown, length = 200) => (typeof value === 'string' ? value.slice(0, length) : '');

export const emptyInfo = (): ThemeInfo => ({ name: '', version: '1.0.0', description: '', author: '', homepage: '' });

/** The rules of the forum for the name of a theme folder; the included themes can't be replaced. */
export function checkName(name: string, included: string[]): string | null {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/.test(name)) {
    return 'Use 1 to 50 letters, digits, - and _ for the name.';
  }

  return included.some(theme => theme.toLowerCase() === name.toLowerCase())
    ? `"${name}" is a theme of YAF.NET, choose another name.`
    : null;
}

export const checkHomepage = (homepage: string) =>
  homepage === '' || (/^https?:\/\//i.test(homepage) && URL.canParse(homepage))
    ? null
    : 'The website has to start with https:// or http://.';

export function packageJson({ kit, base, webFont, settings, info }: Project, license: string): string {
  return `${JSON.stringify({ ...info, license, themeBuilder: { kit, base, webFont, settings } }, null, 2)}\n`;
}

export function createPackage(name: string, files: Record<string, string | Uint8Array>): Uint8Array<ArrayBuffer> {
  const entries = Object.entries(files)
    .map(([file, content]) => [`${name}/${file}`, typeof content === 'string' ? strToU8(content) : content]);

  return zipSync(Object.fromEntries(entries)) as Uint8Array<ArrayBuffer>;
}

/** Reads the project from a theme package of the theme builder. */
export function readPackage(data: Uint8Array): Project {
  if (data.length > maxSize) {
    throw new Error('The file is too large.');
  }

  let json: string | undefined;

  try {
    const files = unzipSync(data, {
      filter: file => /^([^/]+\/)?package\.json$/.test(file.name) && file.originalSize < 100_000
    });

    json = Object.values(files).map(file => strFromU8(file))[0];
  } catch {
    throw new Error('The file is not a ZIP file.');
  }

  const project = json === undefined ? null : parseProject(json);

  if (!project) {
    throw new Error('The theme was not created with the theme builder.');
  }

  return project;
}

/** Reads the project from a package.json, null if it is not from the theme builder. */
export function parseProject(json: string): Project | null {
  let source: Record<string, unknown> | null;

  try {
    source = JSON.parse(json);
  } catch {
    return null;
  }

  const builder = source?.themeBuilder as Record<string, unknown> | undefined;

  if (!source || typeof builder !== 'object' || builder === null) {
    return null;
  }

  return {
    kit: text(builder.kit, 20),
    base: text(builder.base, 50),
    webFont: builder.webFont === true,
    settings: parseSettings(builder.settings),
    info: {
      name: text(source.name, 50),
      version: text(source.version, 20) || '1.0.0',
      description: text(source.description),
      author: text(source.author),
      homepage: text(source.homepage)
    }
  };
}
