import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppHeaderBrand } from './AppHeader.brand.native';
import { brandGradient, highlightOf, initialsOf } from './AppHeader.colors.native';
import { AppHeaderIdentity, AppHeaderStatus } from './AppHeader.identity.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, getContrastRatio, hexToRgb } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';

type Slop = { top: number; bottom: number };
const drawPressable = vi.fn<(props: Record<string, unknown>) => void>();

// react-native-web draws no `hitSlop`, so the press area is read off the prop.
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    drawPressable(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

afterEach(() => {
  drawPressable.mockClear();
});

const LONG = 'Restaurante e Confeitaria Nossa Senhora da Conceição dos Navegantes';
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
const byId = (id: string): HTMLElement => screen.getByTestId(id);

describe('the mark colours (native)', () => {
  it('derives the highlight the web derives', () => {
    expect(highlightOf('#1976d2')).toBe('#6140e8');
    expect(brandGradient('#1976d2')).toBe('linear-gradient(135deg, #1976d2 0%, #6140e8 100%)');
  });

  it('gives a colour it cannot read back as it is', () => {
    expect(highlightOf('var(--brand)')).toBe('var(--brand)');
  });

  it('takes the first and the last initial', () => {
    expect(initialsOf('Future Drink Bar')).toBe('FB');
    expect(initialsOf('  ')).toBe('·');
  });
});

describe('AppHeaderBrand (native)', () => {
  it('is a picture named by the store, with the initials kept from the reader', () => {
    render(<AppHeaderBrand name="Future Drink" />);
    expect(screen.getByRole('img', { name: 'Future Drink' })).toBe(byId('app-header-brand'));
    expect(byId('app-header-brand-initials')).toHaveTextContent('FD');
    expect(byId('app-header-brand-initials')).toHaveAttribute('aria-hidden', 'true');
  });

  it.each([
    ['xs', 24, 10],
    ['sm', 32, 13],
    ['md', 40, 16],
    ['lg', 48, 19],
    ['xl', 56, 22],
  ] as const)('draws %s at %dpx with initials of %dpx', (size, edge, font) => {
    render(<AppHeaderBrand name="Future Drink" size={size} />);
    expect(styleOf(byId('app-header-brand')).width).toBe(`${edge}px`);
    expect(styleOf(byId('app-header-brand')).height).toBe(`${edge}px`);
    expect(byId('app-header-brand-initials').style.fontSize).toBe(`${font}px`);
  });

  it('is rounded, or a circle', () => {
    const { rerender } = render(<AppHeaderBrand name="A" />);
    expect(styleOf(byId('app-header-brand')).borderTopLeftRadius).toBe('30%');
    rerender(<AppHeaderBrand name="A" shape="circle" />);
    expect(styleOf(byId('app-header-brand')).borderTopLeftRadius).toBe('50%');
  });

  it("is painted in the store's colour, and in the theme's primary for none or for one that is no colour", () => {
    const { rerender } = render(<AppHeaderBrand name="A" seedColor="#0a7d33" />);
    expect(styleOf(byId('app-header-brand')).backgroundColor).toBe('rgb(10, 125, 51)');
    const primary = createUiTheme().palette.primary.main;
    render(<AppHeaderBrand name="A" dataTestId="none" />);
    const drawn = styleOf(byId('none')).backgroundColor;
    expect(drawn).toBe(hexToRgb(primary));
    rerender(<AppHeaderBrand name="A" seedColor="tomate" />);
    expect(styleOf(byId('app-header-brand')).backgroundColor).toBe(drawn);
  });

  it.each([
    ['hsl(220 60% 50%)', '#3366cc', 'rgb(51, 102, 204)'],
    ['hsl(-140deg 60% 50%)', '#3366cc', 'rgb(51, 102, 204)'],
    ['hsl(0.5turn, 60%, 50%)', '#33cccc', 'rgb(51, 204, 204)'],
    ['hsl(60 60% 50%)', '#cccc33', 'rgb(204, 204, 51)'],
    ['hsl(220 160% 50%)', '#0055ff', 'rgb(0, 85, 255)'],
    ['hsl(220 -10% 50%)', '#808080', 'rgb(128, 128, 128)'],
    ['hsl(220, 160%, 50%)', '#0055ff', 'rgb(0, 85, 255)'],
    ['hsla(220 60% 50% / 0.4)', 'hsla(220, 60%, 50%, 0.4)', 'rgba(51, 102, 204, 0.4)'],
  ])('paints %s as it paints %s, with the same ink', (seedColor, same, painted) => {
    render(<AppHeaderBrand name="A" seedColor={seedColor} />);
    render(<AppHeaderBrand name="A" seedColor={same} dataTestId="same" />);
    expect(styleOf(byId('app-header-brand')).backgroundColor).toBe(painted);
    expect(styleOf(byId('same')).backgroundColor).toBe(painted);
    expect(byId('app-header-brand-initials').style.color).toBe(byId('same-initials').style.color);
  });

  it.each(['#1976d2', '#ff9800', '#ffeb3b', '#e53935', '#8bc34a', '#777777', '#111111'])(
    'writes initials that read at 4.5:1 on %s',
    (seedColor) => {
      render(<AppHeaderBrand name="Future Drink" seedColor={seedColor} />);
      const [r, g, b, a = '1'] = byId('app-header-brand-initials').style.color.match(/[\d.]+/g) ?? [];
      const ink = blend(seedColor, `rgb(${r}, ${g}, ${b})`, Number(a));
      expect(getContrastRatio(ink, seedColor)).toBeGreaterThanOrEqual(4.5);
    },
  );

  /** Each seen over the theme's paper, whole. */
  it.each([
    ['light', '#0055ff66', '#99bbff'],
    ['light', 'rgba(0, 85, 255, 0.4)', '#99bbff'],
    ['light', 'rgba(0, 85, 255, 40%)', '#99bbff'],
    ['light', 'hsl(220 100% 50% / 40%)', '#99bbff'],
    ['light', 'hsla(220, 100%, 50%, 0.4)', '#99bbff'],
    ['dark', '#ffeb3b33', undefined],
  ] as const)('writes the initials for the colour the eye sees, in %s, on %s', (mode, seedColor, flat) => {
    const theme = createUiTheme({ mode });
    const seen = flat ?? blend(theme.palette.background.paper, '#ffeb3b', 0.2);
    render(
      <UiProvider theme={theme}>
        <AppHeaderBrand name="A" seedColor={seedColor} />
        <AppHeaderBrand name="A" seedColor={seen} dataTestId="seen" />
        <AppHeaderBrand name="A" seedColor={mode === 'light' ? '#0055ff' : '#ffeb3b'} dataTestId="opaque" />
      </UiProvider>,
    );
    const ink = byId('app-header-brand-initials').style.color;
    expect(ink).toBe(byId('seen-initials').style.color);
    expect(ink).not.toBe(byId('opaque-initials').style.color);
    expect(styleOf(byId('app-header-brand')).backgroundColor).toMatch(/^rgba\(/);
  });

  it('draws the logo in place of the initials', () => {
    render(<AppHeaderBrand name="Future Drink" logoUrl="https://example.com/logo.png" />);
    expect(byId('app-header-brand-logo')).toBeInTheDocument();
    expect(screen.queryAllByTestId('app-header-brand-initials')).toHaveLength(0);
  });
});

describe('a logo that does not load (native)', () => {
  it('gives its box back to the initials, and a new logo gets its own attempt', async () => {
    const tried: Array<{ src: string; onerror?: (event: unknown) => void }> = [];
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        constructor() {
          tried.push(this);
        }
      },
    );
    const { rerender } = render(<AppHeaderBrand name="Future Drink" logoUrl="https://example.com/a.png" />);
    act(() => tried.at(-1)?.onerror?.({}));
    expect(await screen.findByTestId('app-header-brand-initials')).toHaveTextContent('FD');
    expect(styleOf(byId('app-header-brand')).width).toBe('40px');
    rerender(<AppHeaderBrand name="Future Drink" logoUrl="https://example.com/b.png" />);
    expect(await screen.findByTestId('app-header-brand-logo')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe('AppHeaderStatus (native)', () => {
  it('reads as one sentence on one line, with the separator kept from the reader', () => {
    render(<AppHeaderStatus tone="success" items={['Aberto agora', 'Retirada no balcão']} />);
    const line = byId('app-header-status').lastElementChild as HTMLElement;
    expect(line.textContent).toBe('Aberto agora · Retirada no balcão');
    expect(screen.getByText('·')).toHaveAttribute('aria-hidden', 'true');
    expect(styleOf(line).textOverflow).toBe('ellipsis');
    expect(line.style.fontSize).toBe('14px');
  });

  it.each(['success', 'danger', 'neutral'] as const)('has a dot in the %s accent, hidden from the reader', (tone) => {
    render(<AppHeaderStatus tone={tone} items={['Aberto']} />);
    const dot = byId('app-header-status-dot');
    expect(dot).toHaveAttribute('aria-hidden', 'true');
    expect(styleOf(dot).width).toBe('8px');
    expect(styleOf(dot).backgroundColor).toBe(hexToRgb(createUiTheme().palette[tone].main));
  });

  it('has no dot without a tone, and drops empty segments', () => {
    render(<AppHeaderStatus items={['Aberto', null, '', undefined, 'até 22h']} separator="–" />);
    expect(screen.queryAllByTestId('app-header-status-dot')).toHaveLength(0);
    expect(byId('app-header-status')).toHaveTextContent('Aberto – até 22h');
  });

  it('draws nothing with no segment left', () => {
    const { container } = render(<AppHeaderStatus items={[null, '']} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps a control among its segments pressable, outside the text', () => {
    const onClick = vi.fn();
    render(<AppHeaderStatus items={['Aberto', <Button key="m" onClick={onClick}>Mesa 4</Button>]} />);
    const control = screen.getByRole('button', { name: 'Mesa 4' });
    fireEvent.click(control);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Aberto')).not.toContainElement(control);
    expect(byId('app-header-status')).toHaveTextContent('Aberto·Mesa 4');
  });

  it('takes an element as the separator', () => {
    render(<AppHeaderStatus items={['a', 'b']} separator={<Text testID="bar">|</Text>} />);
    expect(byId('bar').closest('[aria-hidden="true"]')).not.toBeNull();
  });
});

describe('AppHeaderIdentity (native)', () => {
  it('is static text without onDisclose', () => {
    render(<AppHeaderIdentity title="Bistrô" />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(byId('app-header-identity')).toContainElement(byId('app-header-identity-title'));
    expect(screen.queryAllByTestId('app-header-identity-chevron')).toHaveLength(0);
    expect(screen.getByRole('img', { name: 'Bistrô' })).toBe(byId('app-header-identity-brand'));
  });

  it('opens from the name row, named and marked as what opens a dialog', () => {
    const onDisclose = vi.fn();
    const { rerender } = render(<AppHeaderIdentity title="Bistrô" onDisclose={onDisclose} />);
    const button = screen.getByRole('button', { name: 'Detalhes de Bistrô' });
    expect(button).toBe(byId('app-header-identity'));
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(styleOf(byId('app-header-identity-chevron')).transform).not.toContain('rotate');
    fireEvent.click(button);
    expect(onDisclose).toHaveBeenCalledTimes(1);
    expect(onDisclose).toHaveBeenCalledWith();
    rerender(<AppHeaderIdentity title="Bistrô" onDisclose={onDisclose} disclosed discloseLabel="Sobre a loja" />);
    expect(screen.getByRole('button', { name: 'Sobre a loja' })).toHaveAttribute('aria-expanded', 'true');
    expect(styleOf(byId('app-header-identity-chevron')).transform).toBe('rotate(180deg)');
  });

  it('is as tall to a finger as the least touch target', () => {
    render(<AppHeaderIdentity title="Bistrô" onDisclose={() => undefined} />);
    const drawn = drawPressable.mock.calls.map(([props]) => props).filter((props) => props.testID === 'app-header-identity');
    const slop = drawn.at(-1)?.hitSlop as Slop;
    expect(17 * 1.2 + 4 + slop.top + slop.bottom).toBeGreaterThanOrEqual(40);
  });

  it('tints under the mouse, and clears as it leaves', () => {
    render(<AppHeaderIdentity title="Bistrô" onDisclose={() => undefined} />);
    const button = byId('app-header-identity');
    const plain = styleOf(button).backgroundColor;
    fireEvent.pointerEnter(button);
    fireEvent.mouseEnter(button);
    expect(styleOf(button).backgroundColor).not.toBe(plain);
    fireEvent.pointerLeave(button);
    fireEvent.mouseLeave(button);
    expect(styleOf(button).backgroundColor).toBe(plain);
  });

  it('draws the focus ring in the primary colour', async () => {
    render(<AppHeaderIdentity title="Bistrô" onDisclose={() => undefined} />);
    const button = byId('app-header-identity');
    button.matches = () => true;
    fireEvent.focusIn(button);
    await waitFor(() => expect(styleOf(button).outlineWidth).toBe('2px'));
    expect(styleOf(button).outlineColor).toBe(hexToRgb(createUiTheme().palette.primary.main));
    fireEvent.focusOut(button);
    await waitFor(() => expect(styleOf(button).outlineWidth).not.toBe('2px'));
  });

  it('keeps a long name on one line, ended by an ellipsis, and whole in the name', () => {
    render(<AppHeaderIdentity title={LONG} onDisclose={() => undefined} />);
    const title = byId('app-header-identity-title');
    expect(title).toHaveTextContent(LONG);
    expect(styleOf(title).textOverflow).toBe('ellipsis');
    expect(styleOf(title).whiteSpace).toMatch(/nowrap|pre/);
    expect(screen.getByRole('button', { name: `Detalhes de ${LONG}` })).toBeInTheDocument();
  });

  it.each([
    ['xs', 14],
    ['md', 17],
    ['xl', 24],
  ] as const)('writes the %s title at %dpx', (size, px) => {
    render(<AppHeaderIdentity title="Bistrô" size={size} />);
    expect(byId('app-header-identity-title').style.fontSize).toBe(`${px}px`);
    expect(byId('app-header-identity-title').style.fontWeight).toBe('700');
  });

  it.each([
    ['xs', 24, 14, 10],
    ['md', 40, 17, 8],
    ['xl', 56, 24, 4],
  ] as const)('passes the size %s to its mark, and to the name row and press area it opens from', (size, edge, px, reach) => {
    render(<AppHeaderIdentity title="Bistrô" size={size} onDisclose={() => undefined} />);
    expect(styleOf(byId('app-header-identity-brand')).width).toBe(`${edge}px`);
    expect(byId('app-header-identity-title').style.fontSize).toBe(`${px}px`);
    const drawn = drawPressable.mock.calls.map(([props]) => props).filter((props) => props.testID === 'app-header-identity');
    expect(drawn.at(-1)?.hitSlop).toEqual({ top: reach, bottom: reach });
  });

  it.each([
    ['xs', 11.76],
    ['xl', 20.16],
  ] as const)('draws the bar of the %s title %dpx high while it loads', (size, height) => {
    render(<AppHeaderIdentity title="Bistrô" size={size} loading />);
    const [title] = (byId('app-header-identity-loading').lastElementChild as HTMLElement).children;
    expect(parseFloat(styleOf(title?.firstElementChild as Element).height)).toBeCloseTo(height, 1);
  });

  it('takes the title ink of the dark theme', () => {
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <AppHeaderIdentity title="Bistrô" />
      </UiProvider>,
    );
    expect(byId('app-header-identity-title').style.color).toBe('rgb(255, 255, 255)');
  });

  it('puts the subtitle and the status outside the button, so a control in them has its own press', () => {
    const onDisclose = vi.fn();
    const onMesa = vi.fn();
    render(
      <AppHeaderIdentity
        title="Bistrô"
        subtitle="Cozinha de autor"
        onDisclose={onDisclose}
        status={<AppHeaderStatus items={[<Button key="m" onClick={onMesa}>Mesa 4</Button>]} />}
      />,
    );
    const button = byId('app-header-identity');
    expect(button).not.toContainElement(screen.getByText('Cozinha de autor'));
    expect(button).not.toContainElement(byId('app-header-status'));
    fireEvent.click(screen.getByRole('button', { name: 'Mesa 4' }));
    expect(onMesa).toHaveBeenCalledTimes(1);
    expect(onDisclose).not.toHaveBeenCalled();
  });

  it('draws a status that is only words', () => {
    render(<AppHeaderIdentity title="Bistrô" status="Aberto" />);
    expect(screen.getByText('Aberto').style.fontSize).toBe('16px');
  });

  it('passes the logo and the colour to its mark, and draws the mark it is given in place of it', () => {
    const { rerender } = render(<AppHeaderIdentity title="A" seedColor="#0a7d33" />);
    expect(styleOf(byId('app-header-identity-brand')).backgroundColor).toBe('rgb(10, 125, 51)');
    rerender(<AppHeaderIdentity title="A" logoUrl="https://example.com/l.png" />);
    expect(byId('app-header-identity-brand-logo')).toBeInTheDocument();
    rerender(<AppHeaderIdentity title="A" mark={<Text testID="mine">M</Text>} />);
    expect(byId('mine')).toBeInTheDocument();
    expect(screen.queryAllByTestId('app-header-identity-brand')).toHaveLength(0);
  });

  it('holds a skeleton, and no name, while it loads', () => {
    render(<AppHeaderIdentity title="Loja" loading onDisclose={() => undefined} />);
    expect(byId('app-header-identity-loading')).toBeInTheDocument();
    expect(screen.queryAllByText('Loja')).toHaveLength(0);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('keeps the placeholder lines apart, and inside the room the actions leave', () => {
    render(<AppHeaderIdentity title="Loja" loading />);
    const lines = byId('app-header-identity-loading').lastElementChild as HTMLElement;
    expect(lines.style.gap).toBe('8px');
    expect([...lines.children].map((line) => getComputedStyle(line).width)).toEqual(['140px', '180px']);
    for (const line of lines.children) expect(getComputedStyle(line).maxWidth).toBe('100%');
  });
});
