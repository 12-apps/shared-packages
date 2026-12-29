// @vitest-environment node
/**
 * Every app ships what Box imports, so the halo's drawing reaches it only as a
 * value from `@12-apps/ui/box-extras` (FUT-7262). The bundler lists the
 * modules, as in an app: a type import does not count.
 */
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const SRC = `${process.cwd()}/src/`;
const BOX = 'components/layout/Box/';

/** Every module `entry` reaches through this package's source, from `src/`; packages are named, not followed. */
async function reached(entry: string): Promise<string[]> {
  const ids: string[] = [];
  await build({
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      minify: false,
      lib: { entry: SRC + entry, formats: ['es'] },
      rollupOptions: { external: (id) => !/^[./]/.test(id) },
    },
    plugins: [
      {
        name: 'reached-modules',
        buildEnd() {
          ids.push(...this.getModuleIds());
        },
      },
    ],
  });
  return ids.map((id) => id.replace(SRC, ''));
}

describe.each([
  { box: `${BOX}Box.tsx`, extras: 'box-extras/index.ts', drawing: `${BOX}box-halo.value.ts` },
  { box: `${BOX}Box.native.tsx`, extras: 'box-extras/index.native.ts', drawing: `${BOX}box-halo.value.native.tsx` },
])('$box ships without box-extras (FUT-7262)', ({ box, extras, drawing }) => {
  it('reaches no halo drawing, which box-extras does', async () => {
    const [modules, extraModules] = await Promise.all([reached(box), reached(extras)]);
    const haloOnly = [extras, drawing, `${BOX}box-halo.metrics.ts`];
    expect(extraModules).toEqual(expect.arrayContaining(haloOnly));
    expect(modules).toContain(`${BOX}Box.metrics.ts`);
    expect(modules.filter((id) => haloOnly.includes(id))).toEqual([]);
  });
});
