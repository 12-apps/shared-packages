// @vitest-environment jsdom
/**
 * `@12-apps/app-shell/react/server-data-views` (FUT-7307): server mode for a
 * list that is drawn on every device. The web build is the one `./react`
 * exports, over the browser's address; the native build keeps the same query
 * string in memory, in the nearest `ListSearchProvider`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { act, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { DataViewQuery, DataViewServer } from '@12-apps/ui/data-display/DataViews';

import { useServerDataViews as fromReact } from '../index';
import * as web from '../server-data-views';
import * as native from '../server-data-views.native';

function query(overrides: Partial<DataViewQuery> = {}): DataViewQuery {
  return { search: '', pills: {}, ranges: {}, sortBy: [], page: 1, pageSize: 20, ...overrides };
}

interface ListProbe {
  List: () => JSX.Element;
  emit: (value: DataViewQuery) => void;
  set: native.SetListSearch;
}

/** A list as a screen writes one, on whichever build it is handed, with its two ways to write. */
function makeList(build: typeof web | typeof native, name = 'search'): ListProbe {
  const drawn: { server?: DataViewServer; setSearch?: native.SetListSearch } = {};
  function List(): JSX.Element {
    const [params, setParams] = build.useListSearch();
    drawn.setSearch = setParams;
    drawn.server = build.useServerDataViews({
      totalCount: 30,
      page: Number(params.get('page') ?? '1'),
      pageSize: 20,
      toParams: (value) => ({
        q: value.search || undefined,
        role: value.pills.role,
        page: value.page > 1 ? String(value.page) : undefined,
      }),
    });
    return <p data-testid={name}>{`${params.toString()} (page ${String(drawn.server.page)})`}</p>;
  }
  return {
    List,
    emit: (value) => act(() => drawn.server?.onQueryChange(value)),
    set: (next, options) => act(() => drawn.setSearch?.(next, options)),
  };
}

const shown = (name = 'search'): string => screen.getByTestId(name).textContent ?? '';

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/list');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('on the web', () => {
  it('is the very useServerDataViews of @12-apps/app-shell/react', () => {
    expect(web.useServerDataViews).toBe(fromReact);
  });

  it("reads and writes the router's search, and the provider draws nothing of its own", () => {
    const list = makeList(web);
    const { container } = render(
      <BrowserRouter>
        <web.ListSearchProvider>
          <list.List />
        </web.ListSearchProvider>
      </BrowserRouter>,
    );
    expect(container.children).toHaveLength(1);
    list.set((current) => {
      current.set('view', 'cards');
      return current;
    });
    list.emit(query({ page: 2 }));
    expect(window.location.search).toBe('?view=cards&page=2');
    expect(shown()).toBe('view=cards&page=2 (page 2)');
  });

  it('replaces the address on a filter, so Back leaves the list instead of undoing it', () => {
    const list = makeList(web);
    render(
      <BrowserRouter>
        <list.List />
      </BrowserRouter>,
    );
    const entries = window.history.length;
    list.emit(query({ pills: { role: ['caixa'] } }));
    expect(shown()).toBe('role=caixa (page 1)');
    expect(window.history.length).toBe(entries);
  });

  it('keeps the newer search under a memory router, where the address never moves', () => {
    const list = makeList(web);
    render(
      <MemoryRouter initialEntries={['/list?q=one']}>
        <list.List />
      </MemoryRouter>,
    );
    // Held: the list has emitted nothing yet, so its search looks new.
    list.emit(query({ search: 'one', pills: { role: ['caixa'] } }));
    list.set(new URLSearchParams('q=two'));
    act(() => vi.advanceTimersByTime(250));
    expect(window.location.search).toBe('');
    expect(shown()).toBe('q=two&role=caixa (page 1)');
  });
});

describe('on React Native', () => {
  function mount(list: ListProbe): ReturnType<typeof render> {
    return render(
      <native.ListSearchProvider>
        <list.List />
      </native.ListSearchProvider>,
    );
  }

  it('applies a filter or a page at once, and the list reads it back', () => {
    const list = makeList(native);
    mount(list);
    list.emit(query({ pills: { role: ['turno, noite', 'caixa'] }, page: 2 }));
    expect(shown()).toBe('role=turno%2C+noite&role=caixa&page=2 (page 2)');
  });

  it('holds a typed search for 250ms, and sends only the last one', () => {
    const list = makeList(native);
    mount(list);
    list.emit(query({ search: 'a' }));
    act(() => vi.advanceTimersByTime(249));
    list.emit(query({ search: 'an' }));
    act(() => vi.advanceTimersByTime(249));
    expect(shown()).toBe(' (page 1)');
    act(() => vi.advanceTimersByTime(1));
    expect(shown()).toBe('q=an (page 1)');
  });

  it('drops an owned param once it clears, and keeps one it does not own', () => {
    const list = makeList(native);
    mount(list);
    list.set(new URLSearchParams('view=cards&page=3'));
    list.emit(query());
    expect(shown()).toBe('view=cards (page 1)');
  });

  it('keeps what another control wrote while a search was held', () => {
    const list = makeList(native);
    mount(list);
    list.emit(query({ search: 'ana' }));
    list.set((current) => {
      current.set('view', 'cards');
      return current;
    });
    act(() => vi.advanceTimersByTime(250));
    expect(shown()).toBe('view=cards&q=ana (page 1)');
  });

  it("hands a setter's function a copy of the search as it is now, never the one on screen", () => {
    const list = makeList(native);
    const { rerender } = mount(list);
    list.set(new URLSearchParams('page=2'));
    const handed: string[] = [];
    list.set((current) => {
      handed.push(current.toString());
      current.set('page', '9');
      return new URLSearchParams('page=2');
    });
    rerender(
      <native.ListSearchProvider>
        <list.List />
      </native.ListSearchProvider>,
    );
    expect(handed).toEqual(['page=2']);
    expect(shown()).toBe('page=2 (page 2)');
  });

  it('never touches the address, which an app does not have', () => {
    const replaceState = vi.spyOn(window.history, 'replaceState');
    const list = makeList(native);
    mount(list);
    list.emit(query({ page: 2 }));
    expect(replaceState).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });

  it('keeps two lists apart, each under its own provider', () => {
    const [one, two] = [makeList(native, 'one'), makeList(native, 'two')];
    render(
      <>
        <native.ListSearchProvider>
          <one.List />
        </native.ListSearchProvider>
        <native.ListSearchProvider>
          <two.List />
        </native.ListSearchProvider>
      </>,
    );
    one.emit(query({ page: 2 }));
    expect(shown('one')).toBe('page=2 (page 2)');
    expect(shown('two')).toBe(' (page 1)');
  });

  it('cancels a held search when the list goes away', () => {
    const list = makeList(native);
    const { rerender } = mount(list);
    list.emit(query({ search: 'ana' }));
    const after = makeList(native, 'after');
    rerender(
      <native.ListSearchProvider>
        <after.List />
      </native.ListSearchProvider>,
    );
    act(() => vi.advanceTimersByTime(1000));
    expect(shown('after')).toBe(' (page 1)');
  });

  it.each([
    ['useListSearch', () => native.useListSearch()],
    [
      'useServerDataViews',
      () => native.useServerDataViews({ totalCount: 0, page: 1, pageSize: 20, toParams: () => ({}) }),
    ],
  ])('%s fails with no provider, and says what is missing', (name, useHook) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Bare(): JSX.Element {
      useHook();
      return <p />;
    }
    expect(() => render(<Bare />)).toThrow(`${name}: no ListSearchProvider above this list.`);
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources, package.json, tsup.config.ts) and never write:
   the assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */
const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** What a source imports at runtime: `import type` is erased from the build. */
function runtimeSpecifiers(file: string): string[] {
  const path = join(pkgRoot, 'src/react', file);
  expect(existsSync(path)).toBe(true);
  const text = readFileSync(path, 'utf8').replace(/\b(?:import|export) type [^;]+;/g, '');
  return [...text.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
}

describe('the entry', () => {
  it('has the same names and types on both builds', () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort());
    expectTypeOf<{ -readonly [Name in keyof typeof native]: (typeof native)[Name] }>().toEqualTypeOf<{
      -readonly [Name in keyof typeof web]: (typeof web)[Name];
    }>();
  });

  it('reaches React alone on native: no router and no web file', () => {
    expect(runtimeSpecifiers('server-data-views.native.ts')).toEqual(['react', './server-data-views-core']);
    expect(runtimeSpecifiers('server-data-views-core.ts')).toEqual(['react']);
  });

  it('declares a react-native condition, first, naming the native build', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    expect(Object.entries(pkg.exports['./react/server-data-views'] ?? {})).toEqual([
      [
        'react-native',
        {
          types: './dist/react/server-data-views.native.d.ts',
          default: './dist/react/server-data-views.native.js',
        },
      ],
      ['types', './dist/react/server-data-views.d.ts'],
      ['default', './dist/react/server-data-views.js'],
    ]);
  });

  it('is built: tsup names both builds the exports map points at', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("'react/server-data-views': 'src/react/server-data-views.ts'");
    expect(tsup).toContain("'react/server-data-views.native': 'src/react/server-data-views.native.ts'");
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
