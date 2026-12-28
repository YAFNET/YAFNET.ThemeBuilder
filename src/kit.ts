export interface Kit {
  version: string;
  themes: Record<string, { license: string | null }>;
  /** The Sass files by path: bootstrap/scss/..., themes/[theme]/..., forum/... */
  files: Record<string, string>;
}

/** Finds a file like Sass does: without extension and with the underscore of a partial. */
export function findFile(files: Kit['files'], path: string): string | null {
  const parts: string[] = [];

  for (const part of path.split('/')) {
    if (part === '..') {
      parts.pop();
    } else if (part !== '.' && part !== '') {
      parts.push(part);
    }
  }

  const name = parts.pop() ?? '';
  const folder = parts.map(part => `${part}/`).join('');

  return [name, `${name}.scss`, `_${name}`, `_${name}.scss`]
    .map(file => folder + file)
    .find(file => Object.hasOwn(files, file)) ?? null;
}
