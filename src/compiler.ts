import * as sass from 'sass';

import { findFile, type Kit } from './kit';

const scheme = 'kit:/';
const pathOf = (url: URL) => decodeURIComponent(url.pathname).replace(/^\/+/, '');

function options(kit: Kit) {
  const importer: sass.Importer<'sync'> = {
    canonicalize(url) {
      const file = findFile(kit.files, url.startsWith('kit:') ? pathOf(new URL(url)) : url);

      return file ? new URL(scheme + file) : null;
    },
    load: url => ({ contents: kit.files[pathOf(url)], syntax: 'scss' })
  };

  return {
    importer,
    importers: [importer],
    // the same as in the theme kit, Bootstrap 5 still uses them
    silenceDeprecations: ['color-functions', 'global-builtin', 'import', 'if-function'] as sass.DeprecationOrId[]
  };
}

/** Builds the style sheet of a theme: the changed variables, then the theme the user started from. */
export function compileTheme(kit: Kit, base: string, scss: string, compressed = false): string {
  const file = `themes/${base}/bootstrap-forum.scss`;

  return sass.compileString(scss + kit.files[file], {
    ...options(kit),
    url: new URL(scheme + file),
    style: compressed ? 'compressed' : 'expanded'
  }).css;
}

const probes: Record<string, string> = {
  primary: '$primary',
  dark: '$dark',
  secondary: '$secondary',
  success: '$success',
  info: '$info',
  warning: '$warning',
  danger: '$danger',
  bodyBg: '$body-bg',
  bodyColor: '$body-color',
  linkColor: '$link-color',
  bodyBgDark: '$body-bg-dark',
  bodyColorDark: '$body-color-dark',
  linkColorDark: '$link-color-dark',
  radius: 'if($enable-rounded, $border-radius, 0)',
  borderWidth: '$border-width',
  shadows: '$enable-shadows',
  gradients: '$enable-gradients',
  fontSize: '$font-size-base'
};

/** Reads the values of the settings as Sass text: the ones of the theme, or with the changed variables before it. */
export function readDefaults(kit: Kit, base: string, scss = ''): Record<string, string> {
  const lines = Object.entries(probes).map(([key, value]) => `--${key}: #{inspect(${value})};`);

  const { css } = sass.compileString(
    `${scss}
@import "themes/${base}/variables";
@import "bootstrap/scss/functions";
@import "bootstrap/scss/variables";
@import "bootstrap/scss/variables-dark";
probe { ${lines.join('\n')} }`,
    options(kit));

  return Object.fromEntries([...css.matchAll(/--(\w+): ([^;]*);/g)].map(match => [match[1], match[2]]));
}
