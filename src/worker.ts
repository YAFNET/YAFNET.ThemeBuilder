import { compileTheme, readDefaults } from './compiler';
import type { Kit } from './kit';
import { buildRelease } from './release';

export type Request =
  | { type: 'load'; kit: Kit }
  | { type: 'defaults'; base: string; scss?: string }
  | { type: 'compile'; base: string; scss: string }
  | { type: 'release'; base: string; scss: string };

let kit: Kit;

async function run(request: Request): Promise<unknown> {
  switch (request.type) {
    case 'load':
      kit = request.kit;
      return null;

    case 'defaults':
      return readDefaults(kit, request.base, request.scss);

    case 'compile':
      return compileTheme(kit, request.base, request.scss);

    case 'release':
      return buildRelease(kit, request.base, request.scss);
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
