/// <reference types="vite/client" />
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import LockOpenOutlined from './glyphs/LockOpenOutlined';
import { Icon } from './Icon.native';
import type { IconGlyph } from './Icon.types';
import { ICON_NAMES, ICON_PATHS } from './paths.generated';
import { UiProvider } from '../provider/UiProvider.native';

describe('Icon (native)', () => {
  it.each(['Home', 'FitnessCenter', 'History', 'VolumeUp', 'VolumeOff'] as const)('renders the shared %s glyph', (name) => {
    render(<Icon name={name} label={name} />);
    const paths = screen.getByTestId(`icon-${name}`).querySelectorAll('path');
    expect(Array.from(paths, (element) => element.getAttribute('d'))).toEqual(ICON_PATHS[name]);
  });

  it.each([
    'Pause',
    'PlayArrow',
    'Print',
    'QrCode',
    'Group',
    'Cake',
    'SwapHoriz',
    'Link',
    'MergeType',
    'CallSplit',
    'ListAlt',
    'EditNote',
    'LockOpen',
    'Receipt',
    'NotificationsActive',
    'RoomService',
    'ReceiptLong',
    'LocalDining',
    'DeliveryDining',
  ] as const)('renders the terminal tile glyph %s', (name) => {
    render(<Icon name={name} label={name} />);
    const paths = screen.getByTestId(`icon-${name}`).querySelectorAll('path');
    expect(paths.length).toBeGreaterThan(0);
    expect(Array.from(paths, (element) => element.getAttribute('d'))).toEqual(ICON_PATHS[name]);
  });

  // The device app glyphs a host's install pages draw: the same generated paths as the web.
  it.each([
    'CreditCardOutlined',
    'DeliveryDiningOutlined',
    'PointOfSaleOutlined',
    'PrintOutlined',
    'ScaleOutlined',
    'SoupKitchenOutlined',
    'TvOutlined',
  ] as const)('renders the device app glyph %s', (name) => {
    render(<Icon name={name} label={name} />);
    const paths = screen.getByTestId(`icon-${name}`).querySelectorAll('path');
    expect(paths.length).toBeGreaterThan(0);
    expect(Array.from(paths, (element) => element.getAttribute('d'))).toEqual(ICON_PATHS[name]);
  });

  // PrintOutlined's dot is a <circle> in @mui/icons-material; the generated path keeps it on native too (FUT-6887).
  it('draws the dot of PrintOutlined', () => {
    render(<Icon name="PrintOutlined" testID="print" />);
    const paths = screen.getByTestId('print').querySelectorAll('path');
    expect(Array.from(paths, (element) => element.getAttribute('d'))[1]).toBe('M17 11.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0');
  });

  it('draws the generated path for the glyph, at the md size', () => {
    render(<Icon name="Close" />);
    const svg = screen.getByTestId('icon-Close');
    expect(svg.getAttribute('width')).toBe('24');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.querySelector('path')?.getAttribute('d')).toBe(ICON_PATHS.Close[0]);
  });

  it('sizes from the scale or an exact number', () => {
    render(
      <>
        <Icon name="Check" size="xs" testID="xs" />
        <Icon name="Check" size={30} testID="n" />
      </>,
    );
    expect(screen.getByTestId('xs').getAttribute('width')).toBe('16');
    expect(screen.getByTestId('n').getAttribute('height')).toBe('30');
  });

  it('fills from the palette, the text colour, or a literal', () => {
    render(
      <UiProvider>
        <Icon name="Info" color="danger" testID="d" />
        <Icon name="Info" testID="t" />
        <Icon name="Info" color="#123456" testID="l" />
      </UiProvider>,
    );
    expect(screen.getByTestId('d').getAttribute('fill')).toBe('#d32f2f');
    expect(screen.getByTestId('t').getAttribute('fill')).toBe('rgba(0, 0, 0, 0.87)');
    expect(screen.getByTestId('l').getAttribute('fill')).toBe('#123456');
  });

  it('is decorative without a label and named with one', () => {
    render(
      <>
        <Icon name="Warning" testID="deco" />
        <Icon name="Warning" label="Atenção" testID="named" />
      </>,
    );
    expect(screen.getByTestId('deco')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('named')).toHaveAttribute('aria-label', 'Atenção');
  });

  it('ships every glyph the list names', () => {
    expect(ICON_NAMES.length).toBeGreaterThan(30);
    for (const name of ICON_NAMES) expect(ICON_PATHS[name].length).toBeGreaterThan(0);
  });
});

/** The same modules the web test holds to `@mui/icons-material`, shape by shape. */
const GLYPHS = Object.values(import.meta.glob<IconGlyph>('./glyphs/*.ts', { eager: true, import: 'default' }));

describe('Icon glyph={…} (native)', () => {
  it('reads the glyph modules', () => {
    expect(GLYPHS).toHaveLength(326);
  });

  it.each(GLYPHS.map((glyph) => [glyph.name, glyph] as const))('draws %s with the paths the web draws', (name, glyph) => {
    render(<Icon glyph={glyph} />);
    const paths = screen.getByTestId(`icon-${name}`).querySelectorAll('path');
    expect(Array.from(paths, (element) => element.getAttribute('d'))).toEqual(glyph.paths);
  });

  it('is the same element as the by-name spelling: size, colour, label and test id', () => {
    const { container: byGlyph } = render(<Icon glyph={{ name: 'Close', paths: ICON_PATHS.Close }} size="lg" color="danger" label="Fechar" />);
    const { container: byName } = render(<Icon name="Close" size="lg" color="danger" label="Fechar" />);
    expect(byGlyph.innerHTML).toBe(byName.innerHTML);
  });

  it('sizes, fills and names an imported glyph', () => {
    render(<Icon glyph={LockOpenOutlined} size="xs" color="danger" label="Aberto" />);
    const svg = screen.getByTestId('icon-LockOpenOutlined');
    expect(svg.getAttribute('width')).toBe('16');
    expect(svg.getAttribute('fill')).toBe('#d32f2f');
    expect(svg).toHaveAttribute('aria-label', 'Aberto');
  });
});
