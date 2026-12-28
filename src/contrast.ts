// Finds text in the preview that is hard to read (WCAG 2: 4.5 to 1, large text 3 to 1).

export interface Finding {
  element: HTMLElement;
  text: string;
  ratio: number;
  /** The contrast the text should have. */
  required: number;
}

type Rgba = [number, number, number, number];

export function parseColor(value: string): Rgba | null {
  const srgb = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/.exec(value);

  if (srgb) {
    return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255, Number(srgb[4] ?? 1)];
  }

  const rgb = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(value);

  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4] ?? 1)] : null;
}

const blend = (top: Rgba, bottom: Rgba): Rgba => [
  top[0] * top[3] + bottom[0] * (1 - top[3]),
  top[1] * top[3] + bottom[1] * (1 - top[3]),
  top[2] * top[3] + bottom[2] * (1 - top[3]),
  1
];

function luminance([r, g, b]: Rgba): number {
  const [red, green, blue] = [r, g, b]
    .map(channel => channel / 255)
    .map(channel => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(text: Rgba, background: Rgba): number {
  const [light, dark] = [luminance(blend(text, background)), luminance(background)].sort((a, b) => b - a);

  return (light + 0.05) / (dark + 0.05);
}

/** The color behind an element, null if it can't be known (a gradient or an image). */
function backgroundOf(element: Element, view: Window): Rgba | null {
  const layers: Rgba[] = [];

  for (let current: Element | null = element; current; current = current.parentElement) {
    const style = view.getComputedStyle(current);

    if (style.backgroundImage !== 'none') {
      return null;
    }

    const color = parseColor(style.backgroundColor);

    if (color && color[3] > 0) {
      layers.push(color);

      if (color[3] === 1) {
        break;
      }
    }
  }

  return layers.reduceRight<Rgba>((bottom, top) => blend(top, bottom), [255, 255, 255, 1]);
}

export function findHardToRead(document: Document): Finding[] {
  const view = document.defaultView!;
  const findings = new Map<string, Finding>();

  for (const element of document.body.querySelectorAll<HTMLElement>('*')) {
    const text = [...element.childNodes]
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent!.trim())
      .join(' ')
      .trim();

    if (!text || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      continue;
    }

    // disabled elements have no minimum, hidden texts are only for screen readers
    if (element.closest(':disabled, .disabled, [aria-disabled="true"], .visually-hidden, .visually-hidden-focusable, .sr-only')) {
      continue;
    }

    const style = view.getComputedStyle(element);
    const color = parseColor(style.color);
    const background = backgroundOf(element, view);

    if (!color || !background) {
      continue;
    }

    const size = Number.parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const ratio = contrast(color, background);

    const required = large ? 3 : 4.5;

    if (ratio >= required) {
      continue;
    }

    // one entry per combination of colors
    const key = `${style.color}|${background.map(Math.round)}`;

    if (!findings.has(key)) {
      findings.set(key, { element, text: text.slice(0, 40), ratio, required });
    }
  }

  return [...findings.values()].sort((a, b) => a.ratio - b.ratio);
}
