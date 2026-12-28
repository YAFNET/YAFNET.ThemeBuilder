import fs from 'node:fs';

import { describe, expect, it } from 'vitest';

import { compileTheme, readDefaults } from '../src/compiler';
import type { Kit } from '../src/kit';
import { allSettings, type Settings, toScss, unsupported } from '../src/settings';

const kits = new URL('../public/kits/', import.meta.url);
const versions: string[] = JSON.parse(fs.readFileSync(new URL('index.json', kits), 'utf8'));

const changes: Settings = {
  primary: '#aa3366', dark: '#331122', secondary: '#445566', success: '#118844', info: '#117799', warning: '#ddaa00',
  danger: '#bb1122', bodyBg: '#fffaf0', bodyColor: '#222222', linkColor: '#772244', bodyBgDark: '#1b1418',
  bodyColorDark: '#eeeeee', linkColorDark: '#ee88aa', radius: 1, borderWidth: 2, shadows: true, gradients: true,
  font: 'serif', headingFont: 'mono', fontSize: 1.125
};

describe.each(versions)('theme kit %s', version => {
  const kit: Kit = JSON.parse(fs.readFileSync(new URL(`${version}/kit.json`, kits), 'utf8'));

  it.each(Object.keys(kit.themes))('%s can be changed', theme => {
    const settings = { ...changes };

    unsupported(kit.files[`themes/${theme}/_bootswatch.scss`]).forEach(key => delete settings[key]);

    const css = compileTheme(kit, theme, toScss(settings, kit.files[`themes/${theme}/_variables.scss`]));

    expect(css).toContain('--bs-primary: #aa3366');
    expect(css).toContain('--bs-body-bg: #fffaf0');
    expect(css).toContain('--bs-body-bg: #1b1418');
    expect(css).toContain('--bs-border-radius: 1rem');
    expect(css).not.toContain('fonts.googleapis.com');
  });

  it.each(Object.keys(kit.themes))('%s has a value for every setting', theme => {
    const defaults = readDefaults(kit, theme);

    for (const { key, type } of allSettings.filter(setting => setting.type !== 'font')) {
      expect(defaults[key], `${key} (${type})`).toBeTruthy();
      expect(defaults[key], key).not.toContain('$');
    }
  });

  it('shows the colors that follow a changed color', () => {
    const scss = toScss({ primary: '#aa3366' }, kit.files['themes/yaf/_variables.scss']);

    expect(readDefaults(kit, 'yaf', scss).linkColor).toBe('#aa3366');
  });

  it('loads the web font only if it is wanted', () => {
    expect(compileTheme(kit, 'cosmo', toScss({}, '', {}, true))).toContain('fonts.googleapis.com');
  });

  it('builds the unchanged theme like the theme kit', () => {
    expect(compileTheme(kit, 'yaf', toScss({}, '')))
      .toBe(compileTheme(kit, 'yaf', ''));
  });
});
