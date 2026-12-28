export const pages = [
  { name: 'index', label: 'Board' },
  { name: 'forum', label: 'Forum' },
  { name: 'topic', label: 'Topic' },
  { name: 'settings', label: 'Form' },
  { name: 'components', label: 'Components' }
];

export type Mode = 'light' | 'dark';
export type View = Mode | 'split';

const folder = new URL('preview/', document.baseURI).href;
const html = new Map<string, Promise<string>>();

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`${url} could not be loaded.`);
  }

  return response.text();
}

function pageHtml(name: string): Promise<string> {
  let page = html.get(name);

  if (!page) {
    page = fetchText(`${folder}${name}.html`);
    html.set(name, page);
  }

  return page;
}

/** The real pages of the forum in two frames, one per color mode. The dark one is cut along a diagonal line. */
export class Preview {
  private readonly frames: Record<Mode, HTMLIFrameElement>;
  private readonly stage: HTMLElement;
  private css = '';
  private width = 1280;
  private current = '';
  /** Where a frame was put by the other one: its scroll event must not be sent back. */
  private readonly synced: Partial<Record<Mode, number>> = {};

  constructor(stage: HTMLElement) {
    this.stage = stage;
    this.frames = {
      light: stage.querySelector<HTMLIFrameElement>('iframe[data-mode="light"]')!,
      dark: stage.querySelector<HTMLIFrameElement>('iframe[data-mode="dark"]')!
    };

    new ResizeObserver(() => this.fit()).observe(stage);
  }

  document(mode: Mode): Document {
    return this.frames[mode].contentDocument!;
  }

  async show(name: string): Promise<void> {
    this.current = name;

    const body = await pageHtml(name);

    if (this.current !== name) {
      return;
    }

    await Promise.all((['light', 'dark'] as const).map(mode => this.load(mode, body)));
    this.setCss(this.css);
  }

  setCss(css: string): void {
    this.css = css;

    for (const mode of ['light', 'dark'] as const) {
      const style = this.document(mode).getElementById('theme');

      if (style) {
        style.textContent = css;
      }
    }
  }

  setView(view: View): void {
    this.stage.dataset.view = view;
  }

  setWidth(width: number): void {
    this.width = width;
    this.stage.classList.toggle('phone', width < 600);
    this.fit();
  }

  private load(mode: Mode, body: string): Promise<void> {
    const frame = this.frames[mode];

    return new Promise(resolve => {
      frame.addEventListener('load', () => {
        const page = frame.contentDocument!;

        // nothing in the preview leads anywhere
        page.addEventListener('submit', event => event.preventDefault());
        page.addEventListener('click', event => {
          if ((event.target as Element).closest('a, button')) {
            event.preventDefault();
          }
        });

        page.addEventListener('scroll', () => this.syncScroll(mode), { passive: true });
        resolve();
      }, { once: true });

      frame.srcdoc = `<!DOCTYPE html>
<html lang="en" data-bs-theme="${mode}">
<head><meta charset="utf-8"><style id="theme"></style><link rel="stylesheet" href="${folder}forum.min.css"></head>
<body id="YafBody">${body}</body>
</html>`;
    });
  }

  private syncScroll(from: Mode): void {
    const top = this.document(from).documentElement.scrollTop;
    const echo = this.synced[from] !== undefined && Math.abs(this.synced[from] - top) <= 1;

    this.synced[from] = undefined;

    if (echo) {
      return;
    }

    const to = from === 'light' ? 'dark' : 'light';
    const other = this.document(to).documentElement;

    if (Math.abs(other.scrollTop - top) > 1) {
      // Bootstrap turns on smooth scrolling: the frames would stop each other in the middle of the animation
      other.scrollTo({ top, behavior: 'instant' });
      this.synced[to] = other.scrollTop;
    }
  }

  private fit(): void {
    const width = this.stage.clientWidth;
    const scale = Math.min(1, width / this.width);

    // a wide window shows a wider page instead of an empty area
    const pageWidth = this.width < 600 ? this.width : Math.max(this.width, width);

    this.stage.style.setProperty('--page-width', `${pageWidth}px`);
    this.stage.style.setProperty('--page-height', `${this.stage.clientHeight / scale}px`);
    this.stage.style.setProperty('--page-scale', `${scale}`);
    this.stage.style.setProperty('--page-left', `${Math.max(0, (width - pageWidth * scale) / 2)}px`);
  }
}

async function asDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** The style sheet of the forum with its fonts included: an image can't load other files. */
async function forumCss(): Promise<string> {
  let css = await fetchText(`${folder}forum.min.css`);

  for (const font of new Set([...css.matchAll(/url\("?([\w-]+\.woff2)"?\)/g)].map(match => match[1]))) {
    css = css.replaceAll(font, await asDataUrl(folder + font));
  }

  return css;
}

/** Draws the board index in the theme as preview image of the package (800 x 500). */
export async function createPreviewImage(css: string, mode: Mode): Promise<{ extension: string; data: Uint8Array }> {
  const page = new DOMParser().parseFromString(await pageHtml('index'), 'text/html');
  const root = page.documentElement;

  // the root of the image is the svg, the variables of ":root" are moved to the html element
  const styles = `${css.replace(/@import[^;]+;/g, '')}\n${await forumCss()}`.replaceAll(':root', '[data-root]');
  const style = page.createElement('style');

  style.textContent = `${styles}\nbody { min-height: 800px; }`;
  root.setAttribute('data-root', '');
  root.setAttribute('data-bs-theme', mode);
  page.head.append(style);
  page.body.id = 'YafBody';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800"><foreignObject width="1280" height="800">${
    new XMLSerializer().serializeToString(root)}</foreignObject></svg>`;

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 500;

  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, 800, 500);

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.85));

  if (!blob) {
    throw new Error('The preview image could not be created.');
  }

  // a browser that can't write webp returns a png
  return { extension: blob.type === 'image/webp' ? 'webp' : 'png', data: new Uint8Array(await blob.arrayBuffer()) };
}
