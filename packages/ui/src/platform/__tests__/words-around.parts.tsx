import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Text } from '../../components/typography/Text/Text';
import { ownWords, wordsInside } from '../words-around';

/** Every key a container can say, each set to what no part says by itself. */
const SAID = { align: 'end', color: 'danger', ink: 'onTint', noWrap: true, wrapAnywhere: true } as const;

type Exported = { name: string; folder: string; component: React.ElementType };
type Modules = Record<string, () => Promise<object>>;
type Context = { args: object; globals: object; parameters: object };
type Draw = (args: object, context: Context) => React.ReactNode;
type Decorate = (Story: React.ComponentType, context: Context) => React.ReactNode;
type Meta = { component?: React.ElementType; args?: object; render?: Draw; decorators?: Decorate[] };
type Story = Omit<Meta, 'component'>;

/** What the test file's own `jsx` calls for each element a story writes. */
export type Written = { as: ((element: React.ReactElement, type: unknown, key: React.Key | undefined) => React.ReactNode) | undefined };

/** A function, or what `memo` and `forwardRef` make: a context draws nothing of its own. */
const isComponent = (value: unknown): value is React.ElementType =>
  (typeof value === 'function' && !(value.prototype instanceof Error)) || (typeof value === 'object' && value !== null && '$$typeof' in value && !('Provider' in value) && !('_context' in value));
/** `Box`, `QRCode`, `Item`: never a hook, a CONSTANT or a helper. */
const isComponentName = (name: string): boolean => name === 'default' || /^[A-Z][A-Za-z]*[a-z]/.test(name);
const folderOf = (file: string): string => `/${file.replace(/^\//, '').replace(/\/[^/]*$/, '')}`;
const componentsIn = (holder: object): [string, React.ElementType][] =>
  Object.entries(holder).filter((one): one is [string, React.ElementType] => isComponentName(one[0]) && isComponent(one[1]));

/** Every component the package's entries export, and the ones they carry (`List.Item`), each once, by the folder of its entry. */
export async function exportedParts(entries: Record<string, string>, modules: Modules): Promise<Exported[]> {
  // `mui/*` is MUI's own, and the entries outside `components` export its parts again: read last, they add only what has no folder of its own.
  const own = (file: string): number => Number(file.startsWith('src/components/')) + Number(file !== 'src/index.ts');
  const files = Object.entries(entries).filter(([entry]) => !entry.startsWith('mui/')).sort(([, a], [, b]) => own(b) - own(a));
  const loaded = await Promise.all(files.map(async ([entry, file]) => {
    const load = modules[`/${file}`];
    return componentsIn(load ? await load() : {}).flatMap(([exported, component]) => {
      const name = exported === 'default' ? entry.replace(/^.*\//, '') : exported;
      const carried = componentsIn(component as object).map(([part, one]) => ({ name: `${name}.${part}`, component: one }));
      return [{ name, component }, ...carried].map((part) => ({ ...part, folder: folderOf(file) }));
    });
  }));
  const seen = new Set<React.ElementType>();
  return loaded.flat().filter(({ component }) => !seen.has(component) && Boolean(seen.add(component)));
}

/** The ids React and the libraries count up: they say how many were drawn before, not what is drawn. */
const settled = (html: string): string =>
  html.replace(/\brandom=\d+/g, '').replace(/url\([^)]*\)/g, '').replace(/[:«]r[0-9a-z]+[:»]|_r_[0-9a-z]+_|\br[0-9a-z]{1,3}(?=\b)/g, 'ID').replace(/\b(mui|radix)-\d+\b/g, 'ID');
/** For a story that never draws the same class names twice: it writes one of those ids in its styles. */
const unhashed = (html: string): string => html.replace(/\bcss-\w+/g, 'css');
const isWord = (node: Node): boolean => node.nodeType === Node.TEXT_NODE && /\p{L}{2,}/u.test(node.textContent ?? '');

/** The page as it stands, and whether a word is on it. */
type Page = { html: string; worded: boolean };
function pageNow(): Page {
  const page = document.body.cloneNode(true) as HTMLElement;
  for (const script of page.querySelectorAll('script')) if (script.textContent === '') script.remove();
  for (const named of page.querySelectorAll('[id]')) named.removeAttribute('id');
  const worded = [page, ...page.querySelectorAll('*')].some((one) => one.localName !== 'style' && [...one.childNodes].some(isWord));
  return { html: settled(page.innerHTML), worded };
}

/** A story that cannot draw here says so, and its parts still ask for one that can. */
class Edge extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }
  override render(): React.ReactNode { return this.state.failed ? <i data-failed /> : this.props.children; }
}

/** What no story draws: written for this test, and read after the part's own stories. */
const SAMPLES = '.samples.tsx';

/** The words themselves: a story's own ones stand outside the container. */
const CALLERS = new Set(['Text', 'Heading', 'InlineText']);

const PROBE = 'the words a caller hands in';

type PartsOptions = {
  written: Written;
  parts: Exported[];
  stories: Modules;
  frame: (children: React.ReactElement) => React.ReactElement;
  /** A part whose folder has no story of it: the story file that draws it. */
  elsewhere: Record<string, string>;
  /** Parts that draw no word of their own: a picture, a line, a provider. Any story of them will do. */
  wordless: readonly string[];
  /** A part no story can draw here, and why. */
  notDrawn: Record<string, string>;
  /** The stories that throw here (`Dashboard.stories.tsx FullComposition`), and why. Any other one that throws is red. */
  failing: Record<string, string>;
  /** The parts whose children are the caller's own words, so a `Text` there takes what the container says. */
  letsThrough: readonly string[];
};

/** Every exported part, alone and inside a container that says everything: it draws the same. */
export function everyPartKeepsItsWords({ written, parts, stories, frame, elsewhere, wordless, notDrawn, failing, letsThrough }: PartsOptions): void {
  const names = new Map<unknown, string>(parts.map(({ component, name }) => [component, name]));
  const through = new Set(letsThrough);
  const now = { said: false, drawn: new Map<string, React.ReactElement<{ children?: React.ReactNode }>>(), probed: undefined as string | undefined };

  const Around = ({ children }: React.PropsWithChildren): React.ReactNode => wordsInside({ text: now.said ? SAID : undefined }, children);
  /** A part the story writes stands inside the container, whether or not it lets it through; the story's own words stand outside it, as they would in a page. */
  const place = (element: React.ReactElement, name: string): React.ReactNode => {
    now.drawn.set(name, element as React.ReactElement<{ children?: React.ReactNode }>);
    if (name === now.probed) return <Around>{React.cloneElement(element, {}, <Text>{PROBE}</Text>)}</Around>;
    if (now.probed !== undefined) return element;
    if (CALLERS.has(name)) return ownWords(element);
    return <Around>{element}</Around>;
  };
  written.as = (element, type, key) => {
    const name = names.get(type);
    // A part the package keeps to itself, or a helper of the story: only an exported part can stand in a caller's box.
    if (name === undefined) return isComponent(type) ? <React.Fragment key={key}>{ownWords(element)}</React.Fragment> : element;
    return <React.Fragment key={key}>{place(element, name)}</React.Fragment>;
  };

  const drawnAs = <Read,>(Drawn: React.ComponentType, inside: boolean, read: () => Read): Read => {
    now.said = inside;
    const { unmount } = render(frame(<Edge><Drawn /></Edge>));
    const page = read();
    unmount();
    cleanup();
    return page;
  };
  const probe = (): string => settled([...document.body.querySelectorAll('*')].find((one) => one.childElementCount === 0 && one.textContent === PROBE)?.outerHTML ?? '');

  const componentOf = (story: Story, meta: Meta): React.ComponentType => {
    const args = { ...meta.args, ...story.args };
    const context = { args, globals: {}, parameters: {} };
    const draw = story.render ?? meta.render;
    const First = (): React.ReactNode => {
      if (draw) return draw(args, context);
      const element = React.createElement(meta.component ?? React.Fragment, args);
      const name = names.get(meta.component);
      return name === undefined ? element : place(element, name);
    };
    return [...(story.decorators ?? []), ...(meta.decorators ?? [])].reduce<React.ComponentType>(
      (Inner, decorate) => () => decorate(Inner, context),
      First,
    );
  };

  async function* storiesIn(files: string[]): AsyncGenerator<[string, React.ComponentType]> {
    for (const file of files) {
      const { default: meta = {}, ...rest } = (await stories[file]!()) as { default?: Meta } & Record<string, Story>;
      for (const [name, story] of Object.entries(rest)) {
        if (typeof story === 'object' && story !== null) yield [`${file} ${name}`, componentOf(story, meta)];
      }
    }
  }

  const samples = Object.keys(stories).filter((file) => file.endsWith(SAMPLES));
  const folders = [...new Set(parts.map(({ folder }) => folder))];

  /** Each sample that opens a part over the page, drawn alone and inside the container. */
  const openOverlays = async (): Promise<{ sample: string; before: Page; after: Page }[]> => {
    const opened = [];
    for await (const [sample, Drawn] of storiesIn(samples)) {
      if (sample.includes(' Open')) opened.push({ sample, before: drawnAs(Drawn, false, pageNow), after: drawnAs(Drawn, true, pageNow) });
    }
    return opened;
  };

  describe('every exported part', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      vi.spyOn(Math, 'random').mockReturnValue(0.4);
    });
    afterEach(() => vi.restoreAllMocks());

    it.each(folders)('draws the same inside a container that says everything: %s', async (folder) => {
      const wanted = new Set(parts.filter((part) => part.folder === folder).map(({ name }) => name).filter((name) => !(name in notDrawn)));
      const own = [
        ...Object.keys(stories).filter((file) => folderOf(file).replace(/\/(stories|__stories__)$/, '') === folder),
        ...new Set([...wanted].flatMap((name) => elsewhere[name] ?? [])),
      ];
      const passed: string[] = [];
      const unread = new Set(wanted);
      const inside: string[] = [];
      const failed: string[] = [];
      // Every story of the folder, not the first that draws each part: a label, an end or an error is often in one story only.
      for await (const [name, Drawn] of storiesIn([...own, ...samples])) {
        if (wanted.size === 0 && !own.some((file) => name.startsWith(file))) break;
        now.drawn = new Map();
        const alone = drawnAs(Drawn, false, pageNow);
        if (alone.html.includes('data-failed')) {
          failed.push(name.replace(/^.*\//, ''));
          continue;
        }
        const drawn = [...now.drawn].filter(([part]) => unread.has(part) || wanted.has(part));
        const within = drawnAs(Drawn, true, pageNow).html;
        const steady = within === alone.html || drawnAs(Drawn, false, pageNow).html === alone.html ? String : unhashed;
        expect.soft(steady(within), name).toBe(steady(alone.html));
        for (const [part, element] of drawn) {
          if (!alone.worded && !wordless.includes(part)) continue;
          wanted.delete(part);
          if (!unread.has(part) || typeof element.props.children === 'function' || element.props.children === undefined) continue;
          now.probed = part;
          const [without, within] = [drawnAs(Drawn, false, probe), drawnAs(Drawn, true, probe)];
          now.probed = undefined;
          if (without === '') continue;
          unread.delete(part);
          inside.push(part);
          if (without !== within) passed.push(part);
        }
      }
      expect(failed, 'these stories throw').toEqual(Object.keys(failing).filter((name) => own.some((file) => file.endsWith(`/${name.split(' ')[0]}`))));
      expect([...wanted], 'no story draws these with words').toEqual([]);
      expect(passed).toEqual(inside.filter((part) => through.has(part)));
    }, 60_000);

    it('draws the same with its overlays open', async () => {
      const overlays = await openOverlays();
      expect(overlays.length).toBeGreaterThan(4);
      expect(overlays.filter(({ before }) => !before.worded || before.html.includes('data-failed'))).toEqual([]);
      expect(overlays.map(({ after }) => after.html)).toEqual(overlays.map(({ before }) => before.html));
    }, 60_000);
  });
}
