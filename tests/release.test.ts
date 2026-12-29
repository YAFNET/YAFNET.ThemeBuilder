import fs from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { Kit } from '../src/kit';
import { buildRelease } from '../src/release';

const kits = new URL('../public/kits/', import.meta.url);
const versions: string[] = JSON.parse(fs.readFileSync(new URL('index.json', kits), 'utf8'));

const rules = (css: string, part: string) => css.split('}').filter(rule => rule.includes(part));

describe.each(versions)('theme kit %s', version => {
  const kit: Kit = JSON.parse(fs.readFileSync(new URL(`${version}/kit.json`, kits), 'utf8'));

  it.each(Object.keys(kit.themes))('%s has a mirrored style sheet', async theme => {
    const { css, rtl } = await buildRelease(kit, theme, '$primary: #aa3366;\n');

    expect(css).toContain('.ms-3{margin-left:');
    expect(rtl).toContain('.ms-3{margin-right:');
    expect(rtl).not.toContain('.ms-3{margin-left:');
    expect(rtl).toContain('--bs-primary: #aa3366');

    // compressed like the other one
    expect(rtl).not.toContain('rtl:');
    expect(rtl.split('\n').length).toBeLessThan(20);
  });

  it('keeps the rules for right-to-left pages and the direction of the spinner', async () => {
    const { css, rtl } = await buildRelease(kit, 'yaf', '');

    expect(rules(css, '[dir=rtl]').length).toBeGreaterThan(0);
    expect(rules(rtl, '[dir=rtl]')).toEqual(rules(css, '[dir=rtl]'));
    expect(rtl).toContain('@keyframes spinner-border{to{transform:rotate(360deg)');
  });
});
