import autoprefixer from 'autoprefixer';
import postcss, { type AcceptedPlugin, type Plugin } from 'postcss';
import rtlcss from 'rtlcss';
import * as sass from 'sass';

import { compileTheme } from './compiler';
import type { Kit } from './kit';

export interface Release {
  css: string;
  /** For right-to-left languages, the forum loads it from YAF.NET 4.2.4. */
  rtl: string;
}

/** The rules a style sheet has for right-to-left pages are not mirrored, they would be on the wrong side again. */
const keepRtlRules: Plugin = {
  postcssPlugin: 'keep-rtl-rules',
  Once(root) {
    root.walkRules(/\[dir=["']?rtl/, rule => {
      rule.before({ text: 'rtl:ignore' });
    });
  }
};

const process = async (css: string, plugins: AcceptedPlugin[]) =>
  (await postcss([autoprefixer({ overrideBrowserslist: 'defaults' }), ...plugins]).process(css, { from: undefined })).css;

/** Builds the style sheets of the theme package. */
export async function buildRelease(kit: Kit, base: string, scss: string): Promise<Release> {
  // the comments with the instructions for RTLCSS are only in the css that is not compressed
  const mirrored = await process(compileTheme(kit, base, scss), [keepRtlRules, rtlcss]);

  return {
    css: await process(compileTheme(kit, base, scss, true), []),
    rtl: sass.compileString(mirrored, { syntax: 'css', style: 'compressed' }).css
  };
}
