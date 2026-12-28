// The settings of a theme and the Sass variables they become. Everything that can come from a file or the browser
// storage passes parseSettings, so only checked values get into the style sheet.

export type SettingType = 'color' | 'range' | 'switch' | 'font';

export interface Setting {
  key: string;
  label: string;
  type: SettingType;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
}

export interface SettingGroup {
  title: string;
  open?: boolean;
  settings: Setting[];
}

export type Value = string | number | boolean;
export type Settings = Record<string, Value>;

const color = (key: string, label: string, hint?: string): Setting => ({ key, label, type: 'color', hint });

export const groups: SettingGroup[] = [
  {
    title: 'Colors',
    open: true,
    settings: [
      color('primary', 'Primary', 'Buttons, links, active elements'),
      color('dark', 'Navigation bar', 'The bar at the top and other dark elements'),
      color('secondary', 'Secondary'),
      color('success', 'Success', 'New posts, confirmations'),
      color('info', 'Info'),
      color('warning', 'Warning'),
      color('danger', 'Danger', 'Delete buttons, errors')
    ]
  },
  {
    title: 'Light mode',
    open: true,
    settings: [
      color('bodyBg', 'Background'),
      color('bodyColor', 'Text'),
      color('linkColor', 'Links')
    ]
  },
  {
    title: 'Dark mode',
    open: true,
    settings: [
      color('bodyBgDark', 'Background'),
      color('bodyColorDark', 'Text'),
      color('linkColorDark', 'Links')
    ]
  },
  {
    title: 'Shape and font',
    settings: [
      { key: 'radius', label: 'Rounded corners', type: 'range', min: 0, max: 1.5, step: 0.125 },
      { key: 'borderWidth', label: 'Border width', type: 'range', min: 0, max: 4, step: 1 },
      { key: 'shadows', label: 'Shadows', type: 'switch' },
      { key: 'gradients', label: 'Gradients', type: 'switch' },
      { key: 'font', label: 'Text font', type: 'font' },
      { key: 'headingFont', label: 'Heading font', type: 'font' },
      { key: 'fontSize', label: 'Font size', type: 'range', min: 0.875, max: 1.25, step: 0.0625 }
    ]
  }
];

export const allSettings: Setting[] = groups.flatMap(group => group.settings);

const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"';

/** Fonts that are installed on the devices of the visitors, nothing is loaded from another server. */
export const fonts: Record<string, { label: string; family: string }> = {
  system: {
    label: 'System',
    family: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif, ${emoji}`
  },
  humanist: {
    label: 'Humanist',
    family: `Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif, ${emoji}`
  },
  geometric: {
    label: 'Geometric',
    family: `Avenir, Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif, ${emoji}`
  },
  rounded: {
    label: 'Rounded',
    family: `ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif, ${emoji}`
  },
  serif: {
    label: 'Serif',
    family: `Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif, ${emoji}`
  },
  mono: {
    label: 'Monospace',
    family: `ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace, ${emoji}`
  }
};

const variables: Record<string, string> = {
  primary: 'primary',
  dark: 'dark',
  secondary: 'secondary',
  success: 'success',
  info: 'info',
  warning: 'warning',
  danger: 'danger',
  bodyBg: 'body-bg',
  bodyColor: 'body-color',
  linkColor: 'link-color',
  bodyBgDark: 'body-bg-dark',
  bodyColorDark: 'body-color-dark',
  linkColorDark: 'link-color-dark'
};

const roles = ['primary', 'secondary', 'success', 'info', 'warning', 'danger', 'dark'];
const hues = ['blue', 'indigo', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal', 'cyan'];

export const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);

/** Takes only the known settings with a valid value. */
export function parseSettings(input: unknown): Settings {
  const result: Settings = {};

  if (typeof input !== 'object' || input === null) {
    return result;
  }

  const source = input as Record<string, unknown>;

  for (const { key, type, min, max } of allSettings) {
    const value = Object.hasOwn(source, key) ? source[key] : undefined;

    const valid =
      type === 'color' ? isColor(value)
        : type === 'switch' ? typeof value === 'boolean'
          : type === 'font' ? typeof value === 'string' && Object.hasOwn(fonts, value)
            : typeof value === 'number' && value >= min! && value <= max!;

    if (valid) {
      result[key] = value as Value;
    }
  }

  return result;
}

/**
 * The named color of the theme a role uses, e.g. blue for "$primary: $blue". The extra styles of the themes use the
 * named colors too (a gradient in the navigation bar), so they have to follow. Not when two roles share the color.
 */
export function sharedHues(themeVariables: string): Record<string, string> {
  const used: Record<string, string[]> = {};

  for (const role of roles) {
    const hue = new RegExp(`^\\$${role}:\\s*\\$([a-z]+)\\s*(?:!default)?\\s*;`, 'm').exec(themeVariables)?.[1];

    if (hue && hues.includes(hue)) {
      (used[hue] ??= []).push(role);
    }
  }

  return Object.fromEntries(
    Object.entries(used).filter(([, names]) => names.length === 1).map(([hue, names]) => [names[0], hue]));
}

/**
 * The settings a theme can't use. Vapor replaces the mixin of Bootstrap for shadows with its own one, which doesn't work
 * with the forum styles when shadows are on.
 */
export const unsupported = (themeStyles = ''): string[] => (/@mixin box-shadow\(/.test(themeStyles) ? ['shadows'] : []);

/** The Sass variables of the changed settings. They stand before the theme, whose variables are all "!default". */
export function toScss(settings: Settings, themeVariables: string, defaults: Settings = {}, webFont = false): string {
  const lines: string[] = [];
  const add = (name: string, value: Value) => lines.push(`$${name}: ${value};`);
  const get = (key: string) => settings[key] ?? defaults[key];
  const shared = sharedHues(themeVariables);

  for (const [key, variable] of Object.entries(variables)) {
    if (settings[key] === undefined) {
      continue;
    }

    add(variable, settings[key]);

    if (shared[key]) {
      add(shared[key], settings[key]);
    }
  }

  // the color of the links follows the primary color in Bootstrap, but not in every theme
  if (settings.primary !== undefined && settings.linkColor === undefined && defaults.linkColor === defaults.primary) {
    add('link-color', settings.primary);
  }

  // the areas and borders are tones between the background and the text
  for (const [suffix, bg, text] of [['', get('bodyBg'), get('bodyColor')], ['-dark', get('bodyBgDark'), get('bodyColorDark')]]) {
    const changed = suffix ? settings.bodyBgDark ?? settings.bodyColorDark : settings.bodyBg ?? settings.bodyColor;

    if (changed === undefined || !isColor(bg) || !isColor(text)) {
      continue;
    }

    add(`body-emphasis-color${suffix}`, text);
    add(`body-secondary-color${suffix}`, `mix(${text}, ${bg}, 78%)`);
    add(`body-tertiary-color${suffix}`, `mix(${text}, ${bg}, 55%)`);
    add(`body-secondary-bg${suffix}`, `mix(${text}, ${bg}, 12%)`);
    add(`body-tertiary-bg${suffix}`, `mix(${text}, ${bg}, 5%)`);
    add(`border-color${suffix}`, `mix(${text}, ${bg}, 20%)`);
    add(`headings-color${suffix}`, 'inherit');
  }

  if (typeof settings.radius === 'number') {
    add('enable-rounded', settings.radius > 0);
    add('border-radius', `${settings.radius}rem`);
    add('border-radius-sm', `${settings.radius * 0.75}rem`);
    add('border-radius-lg', `${settings.radius * 1.5}rem`);
  }

  if (settings.borderWidth !== undefined) {
    add('border-width', `${settings.borderWidth}px`);
  }

  if (settings.shadows !== undefined) {
    add('enable-shadows', settings.shadows);
  }

  if (settings.gradients !== undefined) {
    add('enable-gradients', settings.gradients);
  }

  if (typeof settings.font === 'string') {
    add('font-family-sans-serif', fonts[settings.font].family);
  }

  if (typeof settings.headingFont === 'string') {
    add('headings-font-family', fonts[settings.headingFont].family);
  }

  if (settings.fontSize !== undefined) {
    add('font-size-base', `${settings.fontSize}rem`);
  }

  // the web fonts of the Bootswatch themes come from Google Fonts
  if (!webFont) {
    add('web-font-path', false);
  }

  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}
