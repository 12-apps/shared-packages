// @vitest-environment node
/**
 * A ToggleGroup's app ships what it imports, so the tint, with the contrast
 * maths behind its ink, reaches it only as a value from
 * `@12-apps/ui/toggle-group-extras` (FUT-7262). The bundler lists the
 * modules, as in an app: a type import does not count.
 */
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const SRC = `${process.cwd()}/src/`;
const GROUP = 'components/form/ToggleGroup/';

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
  { group: `${GROUP}ToggleGroup.tsx`, extras: 'toggle-group-extras/index.ts', drawing: `${GROUP}ToggleGroup.tint.ts`, maths: ['tokens/tint.ts', 'tokens/ink-for.ts'] },
  // The native theme calculates its own inks when it is made, so only the tint's part of the maths can stay out.
  { group: `${GROUP}ToggleGroup.native.tsx`, extras: 'toggle-group-extras/index.native.ts', drawing: `${GROUP}ToggleGroup.tint.native.ts`, maths: ['tokens/tint.ts'] },
])('$group ships without toggle-group-extras (FUT-7262)', ({ group, extras, drawing, maths }) => {
  it('reaches no tint nor its contrast maths, which toggle-group-extras does', async () => {
    const [modules, extraModules] = await Promise.all([reached(group), reached(extras)]);
    const tintOnly = [extras, drawing, ...maths];
    expect(extraModules).toEqual(expect.arrayContaining(tintOnly));
    expect(modules).toContain(`${GROUP}ToggleGroup.metrics.ts`);
    expect(modules.filter((id) => tintOnly.includes(id))).toEqual([]);
  });
});
