// @vitest-environment node
import type { StorybookConfig } from '@storybook/react-vite';
import type { InlineConfig, Plugin } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** By variable: a literal import would pull a file outside `rootDir` into the type check. */
const CONFIG = '../../.storybook/main';

/** The names of the Vite plugins the Storybook adds to a build. */
async function pluginNames(): Promise<string[]> {
  const { default: config } = (await import(CONFIG)) as { default: StorybookConfig };
  const viteFinal = config.viteFinal as (base: InlineConfig) => Promise<InlineConfig>;
  const { plugins = [] } = await viteFinal({});
  return (plugins as Plugin[]).map((plugin) => plugin.name);
}

describe('Storybook build (FUT-8051)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('does not instrument the library for an ordinary build', async () => {
    vi.stubEnv('COVERAGE', '');
    expect(await pluginNames()).toEqual([]);
  });

  it('instruments it when coverage is asked for', async () => {
    vi.stubEnv('COVERAGE', 'true');
    expect(await pluginNames()).toContain('vite:istanbul');
  });
});
