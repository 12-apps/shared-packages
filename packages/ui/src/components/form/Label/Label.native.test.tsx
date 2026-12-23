import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, type View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Label, type LabelProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Dialog, DialogContent } from '../../feedback/Dialog/index.native';
import { Link, NavigationProvider, type NavigationBinding } from '../../navigation/Link/index.native';
import { Text } from '../../typography/Text/Text.native';
import { FormControl, FormField } from '../Form/index.native';
import { Input } from '../Input/Input.native';
import { NumberField } from '../NumberField/NumberField.native';

/** What the label's box was handed: react-native-web drops `accessible` before the DOM. */
const box = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const watched = (Real: unknown): React.ElementType => {
    const Watched = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      box.last = props;
      return createElement(Real as React.ElementType, { ...props, ref });
    });
    Watched.displayName = 'Watched';
    return Watched;
  };
  const Animated = { ...native.Animated, View: watched(native.Animated.View) };
  return { ...native, Animated, Pressable: watched(native.Pressable) };
});

const theme = createUiTheme();
const dark = createUiTheme({ mode: 'dark' });
const LONG = 'Nome completo do responsável pelo recebimento da encomenda no endereço de entrega';

/** `rgb(...)` as the DOM writes the colour. */
function drawn(color: string): string {
  const probe = document.createElement('span');
  probe.style.color = color;
  return probe.style.color;
}

const label = (): HTMLElement => screen.getByTestId('label');
const words = (text = 'CEP'): HTMLElement => screen.getByText(text);
const draw = (props: LabelProps = {}): ReturnType<typeof render> => render(<Label dataTestId="label" {...props}>{props.children ?? 'CEP'}</Label>);
/** A label and its field, joined the way a screen joins them. */
const joined = (props: LabelProps = {}, field: React.ReactNode = <Input id="cep" testID="cep" />): React.JSX.Element => (
  <FormControl>
    <Label htmlFor="cep" dataTestId="label" {...props}>{props.children ?? 'CEP'}</Label>
    {field}
  </FormControl>
);
const reducedMotion = (enabled: boolean): void => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Label (native): the field it names', () => {
  it('focuses its field when pressed', async () => {
    render(joined());
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByTestId('cep')).toHaveFocus());
  });

  it('focuses its own of two fields', async () => {
    render(joined({}, [<Input key="a" id="rua" testID="rua" />, <Input key="b" id="cep" testID="cep" />]));
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByTestId('cep')).toHaveFocus());
  });

  it('focuses a NumberField', async () => {
    render(joined({}, <NumberField id="cep" value={3} onChange={vi.fn()} testID="cep" />));
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByRole('spinbutton', { name: 'CEP' })).toHaveFocus());
  });

  it('leaves a disabled field alone, and still names it', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(joined({}, <Input id="cep" disabled testID="cep" />));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'CEP' })).toBeDisabled();
  });

  it.each([
    ['no htmlFor', { htmlFor: undefined }],
    ['an htmlFor that names nothing', { htmlFor: 'numero' }],
  ])('does nothing with %s, and is never a button', (_case, props) => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(joined(props));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId('cep')).not.toHaveAttribute('aria-label');
  });

  it('is a plain box, not a pressable one, with nothing to press for', () => {
    draw();
    expect(box.last.onPress).toBeUndefined();
    expect(label()).not.toHaveAttribute('tabindex');
  });

  it('is no button and no stop of the tab order when it can be pressed', () => {
    render(joined({ onClick: vi.fn() }));
    expect(label()).toHaveAttribute('tabindex', '-1');
    expect(label()).not.toHaveAttribute('role');
  });

  it('calls onClick, then onPress, then focuses the field', async () => {
    const order: string[] = [];
    render(
      joined(
        { onClick: () => order.push('onClick'), onPress: () => order.push('onPress') },
        <Input id="cep" testID="cep" onFocus={() => order.push('focus')} />,
      ),
    );
    fireEvent.click(label());
    await waitFor(() => expect(order).toEqual(['onClick', 'onPress', 'focus']));
  });

  it('does not focus the field when onClick prevents it', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(joined({ onClick: (event) => event.preventDefault() }));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
  });

  it('calls onClick when disabled, as the web does', () => {
    const onClick = vi.fn();
    draw({ disabled: true, onClick });
    fireEvent.click(label());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('meets a field mounted after it, renamed, and unmounted', async () => {
    const { rerender } = render(joined({}, null));
    rerender(joined());
    expect(screen.getByRole('textbox', { name: 'CEP' })).toBeInTheDocument();
    rerender(joined({ children: 'Código postal' }));
    expect(screen.getByRole('textbox', { name: 'Código postal' })).toBeInTheDocument();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    rerender(joined({}, <Input id="numero" testID="numero" />));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
    expect(screen.getByTestId('numero')).not.toHaveAttribute('aria-label');
    rerender(joined({ htmlFor: 'numero' }, <Input id="numero" testID="numero" />));
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'CEP' })).toHaveFocus());
  });

  it('takes its name away with it', () => {
    const { rerender } = render(joined());
    rerender(<FormControl>{null}<Input id="cep" testID="cep" /></FormControl>);
    expect(screen.getByTestId('cep')).not.toHaveAttribute('aria-label');
  });

  it.each<[string, LabelProps, string]>([
    ['its words', {}, 'CEP'],
    ['the mark after them', { required: true }, 'CEP *'],
    ['the mark before them', { required: true, asteriskPlacement: 'start' }, '* CEP'],
    ['an icon of text', { icon: '#', required: true }, '# CEP *'],
    ['an icon of text after them', { icon: '#', iconPosition: 'end', required: true }, 'CEP # *'],
    ['its own aria-label', { 'aria-label': 'Código postal', required: true }, 'Código postal'],
    ['its own accessibilityLabel', { accessibilityLabel: 'Código postal', required: true }, 'Código postal'],
    ['nothing of its helper or its spinner', { helperText: 'Só números', loading: true }, 'CEP'],
    ['a hidden label, with no mark drawn', { srOnly: true, required: true }, 'CEP'],
  ])('names the field with %s', (_case, props, name) => {
    render(joined(props));
    expect(screen.getByRole('textbox', { name })).toBe(screen.getByTestId('cep'));
  });

  it('gives no name, and no bare mark, when it cannot read its words', () => {
    const Words = (): React.JSX.Element => <>CEP</>;
    render(joined({ required: true, children: <Words /> }));
    expect(screen.getByTestId('cep')).not.toHaveAttribute('aria-label');
  });

  it('reaches a field inside a Dialog', async () => {
    render(
      <UiProvider>
        <Dialog open onClose={vi.fn()} aria-label="Endereço">
          <DialogContent>{joined()}</DialogContent>
        </Dialog>
      </UiProvider>,
    );
    fireEvent.click(await screen.findByTestId('label'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'CEP' })).toHaveFocus());
  });

  it('reaches a field from inside a FormField', async () => {
    render(
      <FormField name="rua" dataTestId="field">
        <Label htmlFor="cep" dataTestId="label">CEP</Label>
        <Input id="cep" testID="cep" />
      </FormField>,
    );
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByTestId('cep')).toHaveFocus());
  });
});

describe('Label (native): what a screen reader stops at', () => {
  it('is one stop for its words and mark', () => {
    draw({ required: true });
    expect(box.last.accessible).toBe(true);
  });

  it('is one stop when it can be pressed', () => {
    draw({ onClick: vi.fn() });
    expect(box.last.accessible).toBe(true);
  });

  it('leaves a link inside it a stop of its own', () => {
    const binding: NavigationBinding = {
      useNavigate: () => vi.fn(),
      useLocation: () => ({ pathname: '/', search: '', hash: '' }),
      useParams: () => ({}),
    };
    const children = ['Aceito os ', <Link key="terms" to="/termos">termos</Link>];
    render(<NavigationProvider binding={binding}>{joined({ children })}</NavigationProvider>);
    expect(box.last.accessible).toBe(false);
    expect(screen.getByRole('link', { name: 'termos' })).toBeInTheDocument();
  });

  it('draws only the hidden words when srOnly', () => {
    draw({ srOnly: true, required: true, loading: true, icon: '#', helperText: 'Só números' });
    expect(label()).toHaveTextContent(/^CEP$/);
    expect(label()).toHaveStyle({ width: '1px', height: '1px', position: 'absolute' });
    expect(screen.queryAllByText('Só números')).toHaveLength(0);
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  });
});

describe('Label (native): how it is drawn', () => {
  it.each([
    ['xs', 12, 14.4, 2, 4],
    ['sm', 14, 18.2, 4, 6],
    ['md', 16, 24, 6, 8],
    ['lg', 18, 28.8, 8, 10],
    ['xl', 20, 34, 10, 12],
  ] as const)('draws %s at %i', (size, fontSize, lineHeight, vertical, horizontal) => {
    draw({ size });
    expect(words().style.fontSize).toBe(`${fontSize}px`);
    expect(Number.parseFloat(words().style.lineHeight)).toBeCloseTo(lineHeight);
    expect(label()).toHaveStyle({ paddingTop: `${vertical}px`, paddingLeft: `${horizontal}px` });
  });

  it('is md, regular, body ink and left-aligned by default, on no surface', () => {
    draw();
    expect(words().style).toMatchObject({ fontSize: '16px', fontWeight: '400', textAlign: 'left', textTransform: 'none' });
    expect(words().style.color).toBe(drawn(theme.palette.text.primary));
    expect(label().style.backgroundColor).toBe('');
    expect(label()).toHaveTextContent(/^CEP$/);
  });

  it.each([['light', '300'], ['regular', '400'], ['medium', '500'], ['semibold', '600'], ['bold', '700']] as const)(
    'writes %s at %s',
    (weight, fontWeight) => {
      draw({ weight });
      expect(words().style.fontWeight).toBe(fontWeight);
    },
  );

  it.each(['primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const)('writes %s in its main ink', (color) => {
    draw({ color });
    expect(words().style.color).toBe(drawn(theme.palette[color].main));
  });

  it('takes its inks from the theme it is under', () => {
    render(<UiProvider theme={dark}><Label>CEP</Label></UiProvider>);
    expect(words().style.color).toBe(drawn(dark.palette.text.primary));
  });

  it('writes error over disabled over its colour', () => {
    const { rerender } = render(<Label error disabled color="success">CEP</Label>);
    expect(words().style.color).toBe(drawn(theme.palette.danger.main));
    rerender(<Label disabled color="success">CEP</Label>);
    expect(words().style.color).toBe(drawn(theme.palette.text.disabled));
  });

  it('draws the filled, outlined and glass surfaces in the web\'s strengths', () => {
    const { rerender } = draw({ variant: 'filled', color: 'success' });
    expect(label().style.backgroundColor).toBe(drawn(alpha(theme.palette.success.main, 0.1)));
    expect(label()).toHaveStyle({ borderTopLeftRadius: '4px' });
    rerender(<Label dataTestId="label" variant="outlined" color="success">CEP</Label>);
    expect(label().style.borderTopColor).toBe(drawn(alpha(theme.palette.success.main, 0.5)));
    expect(label()).toHaveStyle({ borderTopWidth: '1px' });
    rerender(<Label dataTestId="label" variant="glass">CEP</Label>);
    expect(label().style.backgroundColor).toBe(drawn(alpha(theme.palette.background.paper, 0.1)));
    expect(label().style.borderTopColor).toBe(drawn(alpha(theme.palette.divider, 0.2)));
  });

  it('has no padding when minimal', () => {
    draw({ variant: 'minimal' });
    expect(label()).toHaveStyle({ paddingTop: '0px', paddingLeft: '0px' });
  });

  it('writes a gradient, its mark too, in its first stop, neutral borrowing primary', () => {
    const { rerender } = render(<Label variant="gradient" required error>CEP</Label>);
    expect(words().style.color).toBe(drawn(theme.palette.primary.light));
    expect(words('*').style.color).toBe(drawn(theme.palette.primary.light));
    rerender(<Label variant="gradient" color="success">CEP</Label>);
    expect(words().style.color).toBe(drawn(theme.palette.success.light));
  });

  it('draws the mark, the icon and the spinner in the web\'s order', () => {
    const { rerender } = draw({ required: true, icon: '#', loading: true });
    expect(label()).toHaveTextContent(/^#CEP\*$/);
    expect(label().lastElementChild).toBe(screen.getByRole('progressbar'));
    expect(words('*').style.color).toBe(drawn(theme.palette.danger.main));
    rerender(<Label dataTestId="label" required icon="#" iconPosition="end" asteriskPlacement="start">CEP</Label>);
    expect(label()).toHaveTextContent(/^\*CEP#$/);
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  });

  it('casts and aligns its words', () => {
    draw({ transform: 'uppercase', align: 'right' });
    expect(words()).toHaveStyle({ textTransform: 'uppercase', textAlign: 'right' });
  });

  it('glows in its own ink', () => {
    const { rerender } = draw({ glow: true, color: 'success' });
    // The theme's success ink at half its strength, as react-native-web writes it.
    expect(words().style.textShadow).toBe('0px 0px 10px rgba(46,125,50,0.50)');
    rerender(<Label testID="label">CEP</Label>);
    expect(words().style.textShadow).toBe('');
  });

  it('draws its helper under it, in the secondary ink, and in the danger one on error', () => {
    const { rerender } = draw({ helperText: 'Só números' });
    expect(words('Só números').style).toMatchObject({ fontSize: '12px', marginTop: '4px' });
    expect(words('Só números').style.color).toBe(drawn(theme.palette.text.secondary));
    expect(label()).not.toHaveTextContent('Só números');
    rerender(<Label error helperText="CEP inválido">CEP</Label>);
    expect(words('CEP inválido').style.color).toBe(drawn(theme.palette.danger.main));
  });

  it('wraps long words, and cuts them at one line with nowrap or truncate', () => {
    const { rerender } = draw({ children: LONG });
    expect(words(LONG)).toHaveStyle({ flexShrink: '1' });
    expect(getComputedStyle(words(LONG)).whiteSpace).toBe('pre-wrap');
    for (const cut of [{ nowrap: true }, { truncate: true }]) {
      rerender(<Label {...cut}>{LONG}</Label>);
      expect(getComputedStyle(words(LONG)).whiteSpace).toBe('nowrap');
    }
  });

  // jsdom lays nothing out: the widths are the `BesideAControl` story's and the packed harness's.
  it.each<[string, LabelProps, number]>([
    ['the longest word, whatever the label\'s length', { children: LONG }, 116],
    ['a short longest word', { children: 'Rua e número' }, 76],
    ['the size, xs', { children: 'Rua e número', size: 'xs' }, 53],
    ['the size, xl', { children: 'Rua e número', size: 'xl' }, 99],
    ['capitals, which are wider', { children: 'Rua e número', transform: 'uppercase' }, 95],
    ['the mark, the icon and the spinner', { children: 'Rua e número', required: true, icon: '#', loading: true }, 136],
    ['words inside an element', { children: <Text>Rua e número</Text> }, 76],
    ['a word of 19 letters, as one of 18', { children: 'a'.repeat(19) }, 172],
    ['an e-mail, as 18 letters of it', { children: 'financeiro.contasapagar@restaurantesaborcaseiro.com.br' }, 172],
  ])('gives way in a row down to %s', (_case, props, floor) => {
    draw(props);
    expect(label()).toHaveStyle({ flexShrink: '1', minWidth: `${floor}px` });
  });

  const Words = (): React.JSX.Element => <>{LONG}</>;
  it.each<[string, React.ReactNode, LabelProps['size']]>([
    ['one word', 'CEP', 'md'],
    ['one word, xs', 'CEP', 'xs'],
    ['one word, xl', 'CEP', 'xl'],
    ['a word of 18 letters', 'a'.repeat(18), 'md'],
    ['a component, whose words it cannot read', <Words key="words" />, 'md'],
  ])('keeps its own width in a row with %s', (_case, children, size) => {
    draw({ children, size });
    expect(label()).toHaveStyle({ flexShrink: '0' });
  });

  it('may break one long word inside its box', () => {
    draw({ children: 'financeiro@restaurante.com.br' });
    expect(words('financeiro@restaurante.com.br')).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
  });

  it('gives its box the caller\'s style, props and ref', () => {
    const ref = React.createRef<View>();
    render(<Label ref={ref} testID="label" nativeID="rotulo" style={{ marginTop: 7 }}>CEP</Label>);
    expect(label()).toHaveStyle({ marginTop: '7px' });
    expect(label()).toHaveAttribute('id', 'rotulo');
    expect(ref.current).toBe(label());
  });

  it('gives its box the ref when it can be pressed', () => {
    const ref = React.createRef<View>();
    render(<Label ref={ref} dataTestId="label" onClick={vi.fn()}>CEP</Label>);
    expect(ref.current).toBe(label());
  });
});

describe('Label (native): the pulse', () => {
  const settled = async (): Promise<void> => {
    await act(async () => { await Promise.resolve(); });
  };

  it('breathes when asked to', async () => {
    reducedMotion(false);
    draw({ pulse: true });
    await waitFor(() => expect(label().style.opacity).not.toBe(''));
  });

  it('stands still for a person who asked for less motion', async () => {
    reducedMotion(true);
    draw({ pulse: true });
    await settled();
    expect(label().style.opacity).toBe('');
  });

  it('stands still by default', async () => {
    reducedMotion(false);
    draw();
    await settled();
    expect(label().style.opacity).toBe('');
  });
});
