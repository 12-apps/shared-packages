// @vitest-environment node
import { transformWithEsbuild } from 'vite';
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob<string>(['./Box.tsx', './Box.native.tsx'], { query: '?raw', import: 'default', eager: true });

/**
 * The guard round the development warning, read as a bundler reads it: the
 * text `process.env.NODE_ENV` is replaced and nothing else is. A browser has no
 * `process`, so one left over in the development build keeps the warning quiet
 * there, which no test that runs under Node can see.
 */
const built = async (file: string, mode: 'development' | 'production'): Promise<string> => {
  const { code } = await transformWithEsbuild(SOURCES[file] ?? '', file, {
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
    jsx: 'automatic',
    legalComments: 'none',
    minifySyntax: true,
    sourcemap: false,
  });
  return code;
};

describe.each([
  ['./Box.tsx', 'warnOfFlow'],
  ['./Box.native.tsx', 'warnOfNativeFlow'],
])('%s, built by a bundler', (file, warning) => {
  it('asks for the warning in development, and reads no `process`', async () => {
    const code = await built(file, 'development');
    expect(code).toContain(`${warning}(`);
    expect(code).not.toMatch(/\bprocess\b/u);
  });

  it('holds nothing of the warning in production', async () => {
    expect(await built(file, 'production')).not.toContain(warning);
  });
});
