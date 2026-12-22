/* eslint-disable test-flakiness/no-unmocked-fs --
   This test reads the package's own source tree on purpose: the files ARE the subject, and the
   tree is read-only here, so there is nothing to mock. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' || name === 'react' ? [] : sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('the entries that are not ./react', () => {
  it('never import react or @12-apps/ui, so a server bundle carries neither', () => {
    const offenders = sources(ROOT).filter((file) =>
      /(?:from|import)\s+['"](react|react-dom|@12-apps\/ui)(\/[^'"]*)?['"]|(?:from|import)\s+['"]\.\.?\/(?:\.\.\/)*react['"/]/.test(readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
