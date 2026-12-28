import autoprefixer from 'autoprefixer';
import postcss from 'postcss';

import { compileTheme, readDefaults } from './compiler';
import type { Kit } from './kit';

export type Request =
  | { type: 'load'; kit: Kit }
  | { type: 'defaults'; base: string; scss?: string }
  | { type: 'compile'; base: string; scss: string; release: boolean };

let kit: Kit;

async function run(request: Request): Promise<unknown> {
  switch (request.type) {
    case 'load':
      kit = request.kit;
      return null;

    case 'defaults':
      return readDefaults(kit, request.base, request.scss);

    case 'compile': {
      const css = compileTheme(kit, request.base, request.scss, request.release);

      if (!request.release) {
        return css;
      }

      const result = await postcss([autoprefixer({ overrideBrowserslist: 'defaults' })]).process(css, { from: undefined });

      return result.css;
    }
  }
}

self.addEventListener('message', async (event: MessageEvent<{ id: number; request: Request }>) => {
  const { id, request } = event.data;

  try {
    self.postMessage({ id, result: await run(request) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
