import { findHardToRead } from './contrast';
import type { Kit } from './kit';
import { createPreviewImage, pages, Preview, type Mode, type View } from './preview';
import { allSettings, fonts, groups, isColor, toScss, unsupported, type Setting, type Settings, type Value } from './settings';
import {
  checkHomepage, checkName, createPackage, emptyInfo, packageJson, parseProject, readPackage, type Project, type ThemeInfo
} from './themePackage';
import type { Release } from './release';
import type { Request } from './worker';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const storageKey = 'yafnet-theme-builder';

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const waiting = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();
let requestId = 0;

worker.addEventListener('message', ({ data }) => {
  const request = waiting.get(data.id);

  waiting.delete(data.id);

  if (data.error === undefined) {
    request?.resolve(data.result as never);
  } else {
    request?.reject(new Error(data.error));
  }
});

worker.addEventListener('error', () => {
  for (const { reject } of waiting.values()) {
    reject(new Error('The compiler could not be started.'));
  }

  waiting.clear();
});

function ask<T>(request: Request): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    waiting.set(++requestId, { resolve, reject });
    worker.postMessage({ id: requestId, request });
  });
}

const preview = new Preview($('stage'));
let kit: Kit;
let defaults: Settings = {};
// with the changes: some colors of a theme follow other ones, e.g. the links the primary color
let effective: Settings = {};
let project: Project = { kit: '', base: 'yaf', webFont: false, settings: {}, info: emptyInfo() };

const themeVariables = () => kit.files[`themes/${project.base}/_variables.scss`] ?? '';
const themeStyles = () => kit.files[`themes/${project.base}/_bootswatch.scss`] ?? '';

function scss(): string {
  const skip = unsupported(themeStyles());
  const settings = Object.fromEntries(Object.entries(project.settings).filter(([key]) => !skip.includes(key)));

  return toScss(settings, themeVariables(), defaults, project.webFont);
}

function setStatus(text: string, error = false): void {
  $('status').textContent = text;
  $('status').classList.toggle('error', error);
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function save(): void {
  try {
    localStorage.setItem(storageKey, packageJson(project, ''));
  } catch {
    // private windows can refuse the storage, the changes are kept until the page is closed
  }
}

// --- settings -------------------------------------------------------------------------------------------------------

/** Sass writes colors as names, rgb() or hex. The canvas knows all of them. */
function toHex(value: string): string | undefined {
  const context = document.createElement('canvas').getContext('2d')!;

  // an unknown value keeps the color before, so it is tried with two different ones
  const results = ['#000000', '#ffffff'].map(start => {
    context.fillStyle = start;
    context.fillStyle = value;

    return context.fillStyle as string;
  });

  return results[0] === results[1] && isColor(results[0]) ? results[0] : undefined;
}

function parseDefaults(source: Record<string, string>): Settings {
  const result: Settings = {};

  for (const { key, type } of allSettings) {
    const value = source[key];

    if (value === undefined) {
      continue;
    }

    const parsed: Value | undefined =
      type === 'color' ? toHex(value) : type === 'switch' ? value === 'true' : Number.parseFloat(value);

    if (parsed !== undefined && !Number.isNaN(parsed)) {
      result[key] = parsed;
    }
  }

  return result;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, properties: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const result = Object.assign(document.createElement(tag), properties);

  result.append(...children);

  return result;
}

const updaters = new Map<string, () => void>();

function change(key: string, value: Value | undefined): void {
  if (value === undefined || value === defaults[key]) {
    delete project.settings[key];
  } else {
    project.settings[key] = value;
  }

  updaters.get(key)!();
  save();
  scheduleCompile();
}

function createControl(setting: Setting, id: string): { control: HTMLElement; update: (value: Value | undefined) => void } {
  const { key, type } = setting;

  if (type === 'color') {
    const picker = element('input', { type: 'color', id });
    const hex = element('input', { className: 'hex', maxLength: 7, pattern: '#?[0-9a-fA-F]{6}', spellcheck: false });

    hex.setAttribute('aria-label', `${setting.label} as hex value`);
    picker.addEventListener('input', () => change(key, picker.value));
    hex.addEventListener('change', () => {
      const value = `#${hex.value.trim().replace(/^#/, '').toLowerCase()}`;

      if (isColor(value)) {
        change(key, value);
      }
    });

    return {
      control: element('span', { className: 'color' }, picker, hex),
      update: value => {
        picker.value = typeof value === 'string' ? value : '#000000';
        hex.value = typeof value === 'string' ? value : '';
        hex.placeholder = 'auto';
      }
    };
  }

  if (type === 'range') {
    const { min, max, step } = setting;
    const input = element('input', { type: 'range', id });
    const output = element('output');

    Object.assign(input, { min: `${min}`, max: `${max}`, step: `${step}` });
    input.addEventListener('input', () => change(key, input.valueAsNumber));

    return {
      control: element('span', { className: 'range' }, input, output),
      update: value => {
        input.value = `${value ?? min}`;
        output.value = key === 'borderWidth' ? `${input.value}px` : `${Math.round(input.valueAsNumber * 16)}px`;
      }
    };
  }

  if (type === 'switch') {
    const input = element('input', { type: 'checkbox', id });

    input.addEventListener('change', () => change(key, input.checked));

    return { control: input, update: value => { input.checked = value === true; } };
  }

  const select = element('select', { id }, element('option', { value: '' }, 'From the theme'),
    ...Object.entries(fonts).map(([value, font]) => element('option', { value }, font.label)));

  select.addEventListener('change', () => change(key, select.value || undefined));

  return { control: select, update: value => { select.value = typeof value === 'string' ? value : ''; } };
}

function createSettings(): void {
  $('groups').append(...groups.map(group => {
    const rows = group.settings.map(setting => {
      const id = `setting-${setting.key}`;
      const { control, update } = createControl(setting, id);
      const label = element('label', { htmlFor: id }, setting.label);
      const undo = element('button', { type: 'button', className: 'undo', title: 'Reset' }, '↺');
      const row = element('div', { className: 'row' }, label, control, undo);

      if (setting.hint) {
        label.append(element('small', {}, setting.hint));
      }

      undo.setAttribute('aria-label', `Reset ${setting.label}`);
      undo.addEventListener('click', () => change(setting.key, undefined));
      updaters.set(setting.key, () => {
        update(project.settings[setting.key] ?? effective[setting.key]);
        row.classList.toggle('changed', project.settings[setting.key] !== undefined);
      });

      return row;
    });

    return element('details', { open: group.open ?? false }, element('summary', {}, group.title), element('div', {}, ...rows));
  }));
}

const updateSettings = () => updaters.forEach(update => update());

// --- preview --------------------------------------------------------------------------------------------------------

let compiling = false;
let compileAgain = false;

/** One build at a time, the last change wins. */
async function scheduleCompile(): Promise<void> {
  if (compiling) {
    compileAgain = true;
    return;
  }

  compiling = true;

  try {
    do {
      compileAgain = false;
      preview.setCss(await ask<string>({ type: 'compile', base: project.base, scss: scss() }));
      effective = parseDefaults(await ask({ type: 'defaults', base: project.base, scss: scss() }));
    } while (compileAgain);

    updateSettings();

    setStatus('');
    scheduleContrast();
  } catch (error) {
    setStatus(messageOf(error), true);
  } finally {
    compiling = false;
  }
}

let contrastTimer = 0;
let marked: HTMLElement | null = null;

function scheduleContrast(): void {
  clearTimeout(contrastTimer);
  contrastTimer = window.setTimeout(showContrast, 400);
}

function showContrast(): void {
  const view = $('stage').dataset.view as View;
  const modes: Mode[] = view === 'split' ? ['light', 'dark'] : [view];
  const findings = modes
    .flatMap(mode => findHardToRead(preview.document(mode)).map(finding => ({ ...finding, mode })))
    .sort((a, b) => a.ratio - b.ratio);

  $('contrastSummary').textContent = findings.length === 0
    ? 'Readability: all texts on this page are easy to read'
    : `Readability: ${findings.length} color ${findings.length === 1 ? 'combination' : 'combinations'} on this page can be hard to read`;

  $('contrastList').replaceChildren(...findings.map(finding => {
    const button = element('button', { type: 'button' }, `“${finding.text}”`,
      element('small', {}, `${finding.mode} mode, contrast ${finding.ratio.toFixed(1)}, recommended ${finding.required}`));

    button.addEventListener('click', () => {
      if (marked) {
        marked.style.outline = '';
      }

      marked = finding.element;
      marked.style.outline = '3px solid #ff00aa';
      marked.scrollIntoView({ block: 'center' });
      setView(finding.mode);
    });

    return element('li', {}, button);
  }));
}

function press(group: string, attribute: string, value: string): void {
  for (const button of $(group).querySelectorAll('button')) {
    button.setAttribute('aria-pressed', `${button.dataset[attribute] === value}`);
  }
}

function setView(view: View): void {
  preview.setView(view);
  press('views', 'view', view);
}

async function showPage(name: string): Promise<void> {
  press('pages', 'page', name);

  try {
    await preview.show(name);
    scheduleContrast();
  } catch (error) {
    setStatus(messageOf(error), true);
  }
}

// --- theme ----------------------------------------------------------------------------------------------------------

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`kits/${path}`);

  if (!response.ok) {
    throw new Error(`${path} could not be loaded (${response.status}).`);
  }

  return response.json() as Promise<T>;
}

/** Loads the theme the user starts from, the changes are kept. */
async function loadBase(): Promise<void> {
  if (kit?.version !== project.kit) {
    kit = await fetchJson<Kit>(`${project.kit}/kit.json`);
    await ask({ type: 'load', kit });
    $('base').replaceChildren(...Object.keys(kit.themes).map(name => element('option', { value: name }, name)));
  }

  if (!Object.hasOwn(kit.themes, project.base)) {
    project.base = 'yaf';
  }

  $<HTMLSelectElement>('base').value = project.base;
  $<HTMLSelectElement>('kit').value = project.kit;
  $<HTMLInputElement>('webFont').checked = project.webFont;
  $('webFontRow').hidden = !themeStyles().includes('$web-font-path');

  for (const { key } of allSettings) {
    $(`setting-${key}`).closest<HTMLElement>('.row')!.hidden = unsupported(themeStyles()).includes(key);
  }

  defaults = parseDefaults(await ask<Record<string, string>>({ type: 'defaults', base: project.base }));
  effective = defaults;
  updateSettings();
  save();
  await scheduleCompile();
}

async function setBase(): Promise<void> {
  setStatus('Loading…');

  try {
    await loadBase();
  } catch (error) {
    setStatus(messageOf(error), true);
  }
}

async function openFile(file: File): Promise<void> {
  try {
    const opened = readPackage(new Uint8Array(await file.arrayBuffer()));
    const versions = [...$<HTMLSelectElement>('kit').options].map(option => option.value);

    project = { ...opened, kit: versions.includes(opened.kit) ? opened.kit : versions[0] };
    await setBase();
  } catch (error) {
    setStatus(messageOf(error), true);
  }
}

const infoFields = ['name', 'version', 'description', 'author', 'homepage'] as const satisfies (keyof ThemeInfo)[];

async function download(): Promise<void> {
  const { info, base } = project;

  for (const field of infoFields) {
    info[field] = $<HTMLInputElement>(field).value.trim();
  }

  info.version ||= '1.0.0';
  save();

  const problem = checkName(info.name, Object.keys(kit.themes)) ?? checkHomepage(info.homepage);

  $('downloadError').textContent = problem ?? '';

  if (problem) {
    return;
  }

  const button = $<HTMLButtonElement>('create');
  button.disabled = true;

  try {
    const [{ css, rtl }, email] = await Promise.all([
      ask<Release>({ type: 'release', base, scss: scss() }),
      fetchJson<Record<string, string>>(`${project.kit}/email/${base}.json`)
    ]);

    const license = kit.themes[base].license;
    const files: Record<string, string | Uint8Array> = {
      'bootstrap-forum.min.css': css,
      'bootstrap-forum.rtl.min.css': rtl,
      'package.json': packageJson(project, license ? 'MIT' : 'Apache-2.0'),
      '_variables.scss': `// ${info.name}, created with the YAF.NET Theme Builder from the theme ${base}\n${scss()}\n${themeVariables()}`,
      ...email
    };

    if (license) {
      files['LICENSE.md'] = license;
    }

    try {
      for (const mode of ['light', 'dark'] as const) {
        const { extension, data } = await createPreviewImage(css, mode);

        files[`preview-${mode}.${extension}`] = data;
      }
    } catch (error) {
      // the forum shows the theme without images
      console.warn(error);
      setStatus('This browser can’t create the preview images, the theme was saved without them.', true);
    }

    const url = URL.createObjectURL(new Blob([createPackage(info.name, files)], { type: 'application/zip' }));

    element('a', { href: url, download: `${info.name}.zip` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    $<HTMLDialogElement>('downloadDialog').close();
  } catch (error) {
    $('downloadError').textContent = messageOf(error);
  } finally {
    button.disabled = false;
  }
}

// --- start ----------------------------------------------------------------------------------------------------------

function addEvents(): void {
  $('settings').addEventListener('submit', event => event.preventDefault());

  $<HTMLSelectElement>('base').addEventListener('change', event => {
    project.base = (event.target as HTMLSelectElement).value;
    project.webFont = false;
    setBase();
  });

  $<HTMLSelectElement>('kit').addEventListener('change', event => {
    project.kit = (event.target as HTMLSelectElement).value;
    setBase();
  });

  $<HTMLInputElement>('webFont').addEventListener('change', event => {
    project.webFont = (event.target as HTMLInputElement).checked;
    save();
    scheduleCompile();
  });

  $('reset').addEventListener('click', () => {
    project.settings = {};
    updateSettings();
    save();
    scheduleCompile();
  });

  $('pages').addEventListener('click', event => {
    const { page } = (event.target as HTMLElement).dataset;

    if (page) {
      showPage(page);
    }
  });

  $('views').addEventListener('click', event => {
    const { view } = (event.target as HTMLElement).dataset;

    if (view) {
      setView(view as View);
      scheduleContrast();
    }
  });

  $('widths').addEventListener('click', event => {
    const { width } = (event.target as HTMLElement).dataset;

    if (width) {
      preview.setWidth(Number(width));
      press('widths', 'width', width);
      scheduleContrast();
    }
  });

  $('open').addEventListener('click', () => $('file').click());

  $<HTMLInputElement>('file').addEventListener('change', event => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (file) {
      openFile(file);
    }

    // the same file can be opened again
    input.value = '';
  });

  $('download').addEventListener('click', () => {
    for (const field of infoFields) {
      $<HTMLInputElement>(field).value = project.info[field];
    }

    $('downloadError').textContent = '';
    $<HTMLDialogElement>('downloadDialog').showModal();
  });

  $('cancel').addEventListener('click', () => $<HTMLDialogElement>('downloadDialog').close());

  $('downloadForm').addEventListener('submit', event => {
    event.preventDefault();
    download();
  });
}

async function start(): Promise<void> {
  setStatus('Loading…');
  createSettings();
  addEvents();

  $('pages').append(...pages.map(({ name, label }) => {
    const button = element('button', { type: 'button' }, label);

    button.dataset.page = name;

    return button;
  }));

  setView('split');
  press('widths', 'width', '1280');

  try {
    const versions = await fetchJson<string[]>('index.json');
    let stored: string | null = null;

    try {
      stored = localStorage.getItem(storageKey);
    } catch {
      // no storage
    }

    $('kit').append(...versions.map(version => element('option', { value: version }, version)));
    project = (stored && parseProject(stored)) || project;

    if (!versions.includes(project.kit)) {
      project.kit = versions[0];
    }

    await Promise.all([showPage(pages[0].name), loadBase()]);
  } catch (error) {
    setStatus(messageOf(error), true);
  }
}

start();
