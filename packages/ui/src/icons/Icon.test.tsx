import CreditCardOutlined from '@mui/icons-material/CreditCardOutlined';
import DeliveryDiningOutlined from '@mui/icons-material/DeliveryDiningOutlined';
import PointOfSaleOutlined from '@mui/icons-material/PointOfSaleOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import ScaleOutlined from '@mui/icons-material/ScaleOutlined';
import SoupKitchenOutlined from '@mui/icons-material/SoupKitchenOutlined';
import TvOutlined from '@mui/icons-material/TvOutlined';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon';
import { ICON_PATHS } from './paths.generated';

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
