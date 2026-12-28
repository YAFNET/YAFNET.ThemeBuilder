import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { checkHomepage, checkName, createPackage, packageJson, type Project, readPackage } from '../src/themePackage';

const project: Project = {
  kit: '4.2.3',
  base: 'cosmo',
  webFont: true,
  settings: { primary: '#aa3366', radius: 0.5 },
  info: { name: 'mytheme', version: '1.2.0', description: 'Test', author: 'Jane', homepage: 'https://example.com/' }
};

describe('theme package', () => {
  it('has the files in the folder of the theme', () => {
    const files = unzipSync(createPackage('mytheme', { 'package.json': packageJson(project, 'MIT'), 'a.css': 'x' }));

    expect(Object.keys(files).sort()).toEqual(['mytheme/a.css', 'mytheme/package.json']);
    expect(JSON.parse(strFromU8(files['mytheme/package.json']))).toMatchObject({ name: 'mytheme', license: 'MIT' });
  });

  it('can be opened again', () => {
    expect(readPackage(createPackage('mytheme', { 'package.json': packageJson(project, 'MIT') }))).toEqual(project);
  });

  it.each([
    ['no zip file', strToU8('text')],
    ['no package.json', zipSync({ 'a.css': strToU8('x') })],
    ['another theme', zipSync({ 'a/package.json': strToU8('{"name":"a"}') })],
    ['broken json', zipSync({ 'a/package.json': strToU8('{') })],
    ['null', zipSync({ 'a/package.json': strToU8('null') })]
  ])('refuses %s', (_, data) => {
    expect(() => readPackage(data)).toThrow(/The (file|theme)/);
  });
});

describe('checks', () => {
  it.each(['', 'my theme', '../x', '-a', 'Cosmo', 'a'.repeat(51)])('refuses the name "%s"', name => {
    expect(checkName(name, ['cosmo'])).not.toBeNull();
  });

  it('accepts a name', () => {
    expect(checkName('my-theme_2', ['cosmo'])).toBeNull();
  });

  it('accepts only http links', () => {
    expect(checkHomepage('')).toBeNull();
    expect(checkHomepage('https://example.com')).toBeNull();
    expect(checkHomepage('javascript:alert(1)')).not.toBeNull();
    expect(checkHomepage('https://')).not.toBeNull();
  });
});
