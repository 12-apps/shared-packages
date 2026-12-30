// @vitest-environment node
/**
 * Every app that draws a Button ships what Button imports, so the ground maths
 * and the ellipsis reach it only as values from `@12-apps/ui/button-extras`
 * (FUT-7256). An import of them by Button, or by any file Button imports, puts
 * them back in every app and changes no pixel: only this test sees it.
 *
 * The bundler lists the modules, as in an app: a type import does not count.
 */
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const SRC = `${process.cwd()}/src/`;
const BUTTON = 'components/form/Button/';
const EXTRAS_PATH = '@12-apps/ui/button-extras';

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
  return ids.map((id) => id.replace(SRC, '')).sort();
}

describe.each([
  {
    button: `${BUTTON}Button.tsx`,
    extras: 'button-extras/index.ts',
    onlyInExtras: [
      'button-extras/index.ts',
      `${BUTTON}Button.ground.styles.ts`,
      `${BUTTON}Button.ground.ts`,
      `${BUTTON}Button.ground.value.tsx`,
      `${BUTTON}Button.ground.warning.ts`,
      `${BUTTON}Button.label.tsx`,
      `${BUTTON}Button.paper.ts`,
      `${BUTTON}Button.paper.value.tsx`,
    ],
  },
  {
    button: `${BUTTON}Button.native.tsx`,
    extras: 'button-extras/index.native.ts',
    onlyInExtras: [
      'button-extras/index.native.ts',
      `${BUTTON}Button.ground.ts`,
      `${BUTTON}Button.ground.value.native.tsx`,
      `${BUTTON}Button.ground.warning.ts`,
      `${BUTTON}Button.native.ground.ts`,
      `${BUTTON}Button.oneLine.native.ts`,
      `${BUTTON}Button.paper.ts`,
      `${BUTTON}Button.paper.value.native.tsx`,
    ],
  },
])('$button ships without button-extras (FUT-7256)', ({ button, extras, onlyInExtras }) => {
  it('reaches no ground maths, no oneLine and no button-extras, directly or through another file', async () => {
    const modules = await reached(button);
    expect(modules).toContain(`${BUTTON}Button.metrics.ts`);
    expect(modules.filter((id) => onlyInExtras.includes(id) || id === EXTRAS_PATH)).toEqual([]);
  });

  // Keeps the list above true: a renamed or a new file goes red here, not unseen.
  it('names every Button file that only button-extras reaches', async () => {
    const [modules, extraModules] = await Promise.all([reached(button), reached(extras)]);
    const added = extraModules.filter((id) => !modules.includes(id));
    expect(added.filter((id) => id.startsWith(BUTTON) || id.startsWith('button-extras/'))).toEqual(onlyInExtras);
  });
});
