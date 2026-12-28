import { describe, expect, it } from 'vitest';

import { allSettings, parseSettings, sharedHues, toScss } from '../src/settings';

describe('parseSettings', () => {
  it('keeps the valid settings', () => {
    const settings = { primary: '#aa3366', radius: 1, shadows: true, font: 'serif' };

    expect(parseSettings(settings)).toEqual(settings);
  });

  it.each([
    { primary: 'red; } body { display: none' },
    { primary: '#AA3366' },
    { radius: 99 },
    { radius: Number.NaN },
    { radius: '1' },
    { shadows: 'true' },
    { font: 'constructor' },
    { unknown: 1 },
    null,
    'text'
  ])('drops %j', input => {
    expect(parseSettings(input)).toEqual({});
  });
});

describe('sharedHues', () => {
  it('finds the named color of a role', () => {
    expect(sharedHues('$primary:   $blue !default;\n$info: $cyan !default;\n$dark: $gray-800 !default;'))
      .toEqual({ primary: 'blue', info: 'cyan' });
  });

  it('ignores a color two roles use', () => {
    expect(sharedHues('$primary: $blue !default;\n$info: $blue !default;')).toEqual({});
  });
});

describe('toScss', () => {
  it('writes only the changes', () => {
    expect(toScss({}, '', {}, true)).toBe('');
    expect(toScss({ success: '#00aa00' }, '', {}, true)).toBe('$success: #00aa00;\n');
  });

  it('turns the web font off by default', () => {
    expect(toScss({}, '')).toBe('$web-font-path: false;\n');
  });

  it('derives the areas from the background and the text of the theme', () => {
    const scss = toScss({ bodyBg: '#fffaf0' }, '', { bodyColor: '#222222' }, true);

    expect(scss).toContain('$body-tertiary-bg: mix(#222222, #fffaf0, 5%);');
    expect(scss).not.toContain('-dark');
  });

  it('turns rounded corners off with 0', () => {
    expect(toScss({ radius: 0 }, '', {}, true)).toContain('$enable-rounded: false;');
  });

  it('knows every setting', () => {
    const values = { color: '#123456', range: 1, switch: true, font: 'serif' };

    for (const { key, type } of allSettings) {
      expect(toScss({ [key]: values[type] }, '', {}, true), key).not.toBe('');
    }
  });
});
