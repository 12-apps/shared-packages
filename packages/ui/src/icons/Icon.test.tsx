/// <reference types="vite/client" />
import CreditCardOutlined from '@mui/icons-material/CreditCardOutlined';
import DeliveryDiningOutlined from '@mui/icons-material/DeliveryDiningOutlined';
import PointOfSaleOutlined from '@mui/icons-material/PointOfSaleOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import ScaleOutlined from '@mui/icons-material/ScaleOutlined';
import SoupKitchenOutlined from '@mui/icons-material/SoupKitchenOutlined';
import TvOutlined from '@mui/icons-material/TvOutlined';
import { render, screen } from '@testing-library/react';
import { createRequire } from 'node:module';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import LockOpenOutlined from './glyphs/LockOpenOutlined';
import LOOKUP_NAMES from './glyphs.json';
import { Icon } from './Icon';
import type { IconGlyph } from './Icon.types';
import IMPORTABLE_NAMES from './importable-glyphs.json';
import { ICON_NAMES, ICON_PATHS } from './paths.generated';

/**
 * Every shape a rendered MUI icon draws, in order, as path data: a `<path>`'s
 * `d`, and a `<circle>` as the two arcs that draw the same disc (the form
 * `scripts/generate-icon-paths.mjs` writes).
 */
function shapes(svg: Element): Array<string | null> {
  return Array.from(svg.querySelectorAll('path, circle'), (element) => {
    if (element.tagName.toLowerCase() === 'path') return element.getAttribute('d');
    const at = (key: string): number => Number(element.getAttribute(key));
    const [cx, cy, r] = [at('cx'), at('cy'), at('r')];
    return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  });
}

describe('Icon (web)', () => {
  it.each(['Home', 'FitnessCenter', 'History', 'VolumeUp', 'VolumeOff'] as const)('renders the shared %s glyph', (name) => {
    render(<Icon name={name} label={name} />);
    const paths = screen.getByTestId(`icon-${name}`).querySelectorAll('path');
    expect(Array.from(paths, (element) => element.getAttribute('d'))).toEqual(ICON_PATHS[name]);
  });

  // The device app glyphs: a screen that drew the MUI icon draws this one and looks the same.
  it.each([
    ['CreditCardOutlined', CreditCardOutlined],
    ['DeliveryDiningOutlined', DeliveryDiningOutlined],
    ['PointOfSaleOutlined', PointOfSaleOutlined],
    ['PrintOutlined', PrintOutlined],
    ['ScaleOutlined', ScaleOutlined],
    ['SoupKitchenOutlined', SoupKitchenOutlined],
    ['TvOutlined', TvOutlined],
  ] as const)('draws %s with the paths of the @mui/icons-material icon it replaces', (name, MuiIcon) => {
    render(
      <>
        <Icon name={name} testID="ours" />
        <MuiIcon data-testid="mui" />
      </>,
    );
    const d = (id: string): Array<string | null> =>
      Array.from(screen.getByTestId(id).querySelectorAll('path'), (element) => element.getAttribute('d'));
    expect(d('ours')).toEqual(ICON_PATHS[name]);
    expect(d('ours')).toEqual(shapes(screen.getByTestId('mui')));
  });

  // PrintOutlined draws its dot as a <circle>; reading only <path> dropped it (FUT-6887).
  it('keeps the dot PrintOutlined draws as a circle, as the path of the same disc', () => {
    render(<Icon name="PrintOutlined" testID="print" />);
    const paths = screen.getByTestId('print').querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths[1]?.getAttribute('d')).toBe('M17 11.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0');
  });

  it('draws the generated path through SvgIcon at the md size', () => {
    render(<Icon name="Close" />);
    const svg = screen.getByTestId('icon-Close');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.querySelector('path')?.getAttribute('d')).toBe(ICON_PATHS.Close[0]);
    expect(svg).toHaveStyle({ fontSize: '1.5rem' });
  });

  it('sizes from the scale or an exact number', () => {
    render(
      <>
        <Icon name="Check" size="xs" testID="xs" />
        <Icon name="Check" size={30} testID="n" />
      </>,
    );
    expect(screen.getByTestId('xs')).toHaveStyle({ fontSize: '1rem' });
    expect(screen.getByTestId('n')).toHaveStyle({ fontSize: '1.875rem' });
  });

  it('fills from the palette, the surrounding text, or a literal', () => {
    render(
      <div style={{ color: 'rgb(1, 2, 3)' }}>
        <Icon name="Info" color="danger" testID="d" />
        <Icon name="Info" testID="t" />
        <Icon name="Info" color="#123456" testID="l" />
      </div>,
    );
    expect(screen.getByTestId('d')).toHaveStyle({ color: '#d32f2f' });
    // `currentColor`: the parent's ink, which is what native cannot inherit and reads from the theme instead.
    expect(screen.getByTestId('t')).toHaveStyle({ color: 'rgb(1, 2, 3)' });
    expect(screen.getByTestId('l')).toHaveStyle({ color: '#123456' });
  });

  it('is decorative without a label and titled with one', () => {
    render(
      <>
        <Icon name="Warning" testID="deco" />
        <Icon name="Warning" label="Atenção" testID="named" />
      </>,
    );
    expect(screen.getByTestId('deco')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('named').querySelector('title')).toHaveTextContent('Atenção');
    expect(screen.getByTestId('named')).not.toHaveAttribute('aria-hidden');
  });
});

/** Every generated glyph module, as a consumer's import would read it. */
const GLYPHS = Object.entries(import.meta.glob<IconGlyph>('./glyphs/*.ts', { eager: true, import: 'default' })).map(
  ([file, glyph]) => ({ file, glyph }),
);
/** The one glyph that does not ship under its MUI name. */
const MUI_NAMES: Record<string, string> = { ForkKnife: 'Restaurant' };
const GLYPH_FILES = GLYPHS.map(({ file }) => file);

describe('Icon glyph={…} (web)', () => {
  it('has a module for every listed glyph, named after it, and no other', () => {
    expect(IMPORTABLE_NAMES).toHaveLength(244);
    expect(GLYPH_FILES).toHaveLength(LOOKUP_NAMES.length + IMPORTABLE_NAMES.length);
    expect(new Set(GLYPH_FILES)).toEqual(
      new Set([...LOOKUP_NAMES, ...IMPORTABLE_NAMES].map((name) => `./glyphs/${name}.ts`)),
    );
    for (const { file, glyph } of GLYPHS) expect(file).toBe(`./glyphs/${glyph.name}.ts`);
  });

  // `ICON_PATHS` reaches every page that draws any Icon: a new glyph goes in importable-glyphs.json.
  it('keeps the by-name table at its 86 glyphs', () => {
    expect(ICON_NAMES).toHaveLength(86);
    expect(ICON_NAMES.filter((name) => IMPORTABLE_NAMES.includes(name))).toEqual([]);
  });

  it.each(GLYPHS.map(({ glyph }) => [glyph.name, glyph] as const))('draws %s as the @mui/icons-material icon does', (name, glyph) => {
    const load = createRequire(`${process.cwd()}/package.json`);
    const MuiIcon = (load(`@mui/icons-material/${MUI_NAMES[name] ?? name}`) as { default: React.ElementType }).default;
    render(
      <>
        <Icon glyph={glyph} testID="ours" />
        <MuiIcon data-testid="mui" />
      </>,
    );
    expect(shapes(screen.getByTestId('ours'))).toEqual(shapes(screen.getByTestId('mui')));
  });

  it('is the same element as the by-name spelling: size, colour, label and test id', () => {
    const { container: byGlyph } = render(<Icon glyph={{ name: 'Close', paths: ICON_PATHS.Close }} size="lg" color="danger" label="Fechar" />);
    const { container: byName } = render(<Icon name="Close" size="lg" color="danger" label="Fechar" />);
    expect(byGlyph.innerHTML).toBe(byName.innerHTML);
  });

  it('sizes, fills and names an imported glyph', () => {
    render(<Icon glyph={LockOpenOutlined} size="xs" color="danger" label="Aberto" />);
    const svg = screen.getByTestId('icon-LockOpenOutlined');
    expect(svg).toHaveStyle({ fontSize: '1rem', color: '#d32f2f' });
    expect(svg.querySelector('title')).toHaveTextContent('Aberto');
    expect(svg).toHaveAttribute('data-icon', 'LockOpenOutlined');
  });

  it('takes a name or a glyph, never both and never neither', () => {
    // @ts-expect-error -- a second source would be ignored in silence
    const both = <Icon name="Close" glyph={LockOpenOutlined} />;
    // @ts-expect-error -- nothing to draw
    const neither = <Icon size="sm" />;
    expect([both, neither]).toHaveLength(2);
  });
});
