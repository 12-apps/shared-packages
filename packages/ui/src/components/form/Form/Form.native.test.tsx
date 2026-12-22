import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { errorTextInk } from './Form.ink.native';
import { Form, FormControl, FormField, FormLabel, FormMessage } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Input } from '../Input/Input.native';
import { NumberField } from '../NumberField/NumberField.native';

/** The props the native field hands `TextInput`: react-native-web drops `accessibilityHint` before the DOM. */
const fieldProps = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const RealInput = native.TextInput as unknown as React.ComponentType<Record<string, unknown>>;
  const TextInput = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    fieldProps.last = props;
    return createElement(RealInput, { ...props, ref });
  });
  TextInput.displayName = 'TextInput';
  return { ...native, TextInput };
});

const theme = createUiTheme();
const LONG_LABEL = 'Nome do cliente que vai ficar responsável pelo pagamento da comanda';
const FIELD = <FormMessage>Campo</FormMessage>;

/** `rgb(...)` as the DOM writes the colour. */
function drawn(color: string): string {
  const probe = document.createElement('span');
  probe.style.color = color;
  return probe.style.color;
}

afterEach(() => {
  fieldProps.last = {};
});

describe('Form (native)', () => {
  const column = (): HTMLElement => screen.getByTestId('form').firstElementChild as HTMLElement;

  it('is a full-width form that stacks its fields, 24 apart, with no width cap', () => {
    render(<Form dataTestId="form"><FormLabel>A</FormLabel></Form>);
    expect(screen.getByRole('form')).toBe(screen.getByTestId('form'));
    expect(screen.getByTestId('form')).toHaveStyle({ width: '100%' });
    expect(column().style.gap).toBe('24px');
    expect(column().style.maxWidth).toBe('');
  });

  it.each([['xs', 8], ['sm', 16], ['md', 24], ['lg', 32], ['xl', 40]] as const)('spaces %s by %i', (spacing, gap) => {
    render(<Form dataTestId="form" spacing={spacing}>{FIELD}</Form>);
    expect(column().style.gap).toBe(`${gap}px`);
  });

  it.each([['sm', 600], ['md', 900], ['lg', 1200], ['xl', 1536]] as const)('caps %s at %i', (maxWidth, cap) => {
    render(<Form dataTestId="form" maxWidth={maxWidth}>{FIELD}</Form>);
    expect(column().style.maxWidth).toBe(`${cap}px`);
  });

  it('draws horizontal and stepped as the column vertical is, and inline as a row that wraps', () => {
    const { rerender } = render(<Form dataTestId="form" variant="horizontal">{FIELD}</Form>);
    expect(column().style.gap).toBe('24px');
    rerender(<Form dataTestId="form" variant="stepped">{FIELD}</Form>);
    expect(column().style.gap).toBe('24px');
    rerender(<Form dataTestId="form" variant="inline">{FIELD}</Form>);
    expect(column()).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });
    expect(column().style.gap).toBe('');
  });

  it('gives a field of an inline form a line of its own, and only there', () => {
    const field = <FormField name="n" label="Nome" dataTestId="f"><Input id="n" /></FormField>;
    const { rerender } = render(<Form variant="inline">{field}</Form>);
    expect(screen.getByTestId('f')).toHaveStyle({ width: '100%' });
    rerender(<Form>{field}</Form>);
    expect(screen.getByTestId('f')).not.toHaveStyle({ width: '100%' });
  });

  it("takes a share of the line off an inline child's style, keeping the rest of it, through a fragment", () => {
    const fields = <><Input dataTestId="i" style={{ flex: 1, minWidth: 150 }} /><Input dataTestId="g" style={{ flexGrow: 1, flexBasis: 0 }} /></>;
    const root = (id: string): HTMLElement => screen.getByTestId(id).closest('[style*="min-width: 150px"]') as HTMLElement;
    const { rerender } = render(<Form dataTestId="form" variant="inline">{fields}</Form>);
    expect(column().children).toHaveLength(2);
    expect(root('i')).toHaveStyle({ minWidth: '150px', width: '100%' });
    for (const item of column().children) {
      const { flexGrow, flexBasis } = (item as HTMLElement).style;
      expect([flexGrow, flexBasis]).toEqual(['', '']);
    }
    rerender(<Form dataTestId="form">{fields}</Form>);
    expect(root('i').style.flexGrow).toBe('1');
  });

  it.each([
    ['flex', { flex: 1 }],
    ['grow', { grow: 1 }],
    ['basis', { basis: 200 }],
    ['style', { style: { flex: 1 } }],
    ['no share', {}],
  ] as const)('gives a Box or a Stack of an inline form a whole line, and no share of its height: %s', (_name, share) => {
    render(<Form dataTestId="form" variant="inline"><Box {...share} dataTestId="b" /><Stack {...share} dataTestId="s" /></Form>);
    for (const id of ['b', 's']) {
      const line = screen.getByTestId(id).parentElement as HTMLElement;
      expect(line.parentElement).toBe(column());
      expect(line).toHaveStyle({ width: '100%' });
      const { flexGrow, flexBasis } = screen.getByTestId(id).style;
      expect([flexGrow, flexBasis]).toEqual(['', '']);
    }
  });

  it('leaves a box drawn over an inline form against the form, not a line of its own', () => {
    render(<Form dataTestId="form" variant="inline"><Box position="absolute" inset={0} dataTestId="over" /></Form>);
    expect(screen.getByTestId('over').parentElement).toBe(column());
  });

  it('gives the whole line to the fields an inline form holds itself, never to one deeper', () => {
    const field = (id: string): React.JSX.Element => <FormField name={id} dataTestId={id}><Input id={id} /></FormField>;
    const Own = (): React.JSX.Element => field('own');
    render(
      <Form variant="inline">
        <>{field('direct')}</>
        <Own />
        <Stack direction="row">{field('row')}<Box flex={1}>{field('boxed')}</Box></Stack>
        <Box><Box>{field('deep')}</Box></Box>
      </Form>,
    );
    for (const id of ['direct', 'own']) expect(screen.getByTestId(id)).toHaveStyle({ width: '100%' });
    for (const id of ['row', 'boxed', 'deep']) expect(screen.getByTestId(id)).not.toHaveStyle({ width: '100%' });
  });

  it('hands its ref, style and view props to the outer view', () => {
    const ref = React.createRef<never>();
    render(<Form ref={ref} dataTestId="form" style={{ padding: 7 }} aria-label="Cliente">{FIELD}</Form>);
    expect(ref.current).toBe(screen.getByTestId('form'));
    expect(screen.getByRole('form', { name: 'Cliente' })).toHaveStyle({ padding: '7px' });
  });
});

describe('FormField (native)', () => {
  it('names its parts after its own test id, and none without one', () => {
    const { rerender } = render(<FormField name="n" label="Nome" helperText="Como na comanda" dataTestId="f"><Input id="n" /></FormField>);
    expect(screen.getByTestId('f-label')).toHaveTextContent('Nome');
    expect(screen.getByTestId('f-control')).toContainElement(screen.getByTestId('input'));
    expect(screen.getByTestId('f-message')).toHaveTextContent('Como na comanda');
    rerender(<FormField name="n" label="Nome" helperText="Como na comanda"><Input id="n" /></FormField>);
    expect(screen.queryAllByTestId(/label|control|message/)).toHaveLength(0);
  });

  it('draws the error in place of the helper, in the error ink, on the label too', () => {
    render(<FormField name="n" label="Nome" error="Informe o nome" helperText="Como na comanda" dataTestId="f"><Input id="n" /></FormField>);
    expect(screen.queryAllByText('Como na comanda')).toHaveLength(0);
    expect(screen.getByTestId('f-message')).toHaveTextContent('Informe o nome');
    expect(screen.getByTestId('f-message').style.color).toBe(drawn(errorTextInk(theme)));
    expect(screen.getByTestId('f-label').style.color).toBe(drawn(errorTextInk(theme)));
  });

  it('sets its two texts on the line height the web ones inherit', () => {
    render(<FormField name="n" label="Nome" helperText="Como na comanda" dataTestId="f"><Input id="n" /></FormField>);
    expect(screen.getByTestId('f-label').style.lineHeight).toBe('21px');
    expect(screen.getByTestId('f-message').style.lineHeight).toBe('18px');
  });

  it('draws no label and no message it was not given', () => {
    render(<FormField name="n" dataTestId="f"><Input id="n" /></FormField>);
    expect(screen.queryAllByTestId('f-label')).toHaveLength(0);
    expect(screen.queryAllByTestId('f-message')).toHaveLength(0);
  });

  it('focuses the field its label names, and names it', async () => {
    render(<FormField name="n" label="Nome" required dataTestId="f"><Input id="n" /></FormField>);
    expect(screen.getByRole('textbox', { name: 'Nome' })).toBe(screen.getByTestId('input'));
    fireEvent.click(screen.getByTestId('f-label'));
    await waitFor(() => expect(screen.getByTestId('input')).toHaveFocus());
  });

  it('reaches a NumberField too, which draws an Input', async () => {
    render(<FormField name="n" label="Quantidade" dataTestId="f"><NumberField id="n" value={2} onChange={vi.fn()} /></FormField>);
    fireEvent.click(screen.getByTestId('f-label'));
    await waitFor(() => expect(screen.getByRole('spinbutton', { name: 'Quantidade' })).toHaveFocus());
  });

  it('leaves a field with another id, a disabled one and a loading one alone', async () => {
    const field = (props: React.ComponentProps<typeof Input>): React.JSX.Element => (
      <FormField name="n" label="Nome" dataTestId="f"><Input {...props} /></FormField>
    );
    const { rerender } = render(field({ id: 'other' }));
    for (const props of [{ id: 'other' }, { id: 'n', disabled: true }, { id: 'n', loading: true }]) {
      rerender(field(props));
      fireEvent.click(screen.getByTestId('f-label'));
      await waitFor(() => expect(document.body).toHaveFocus());
    }
  });
});

describe('FormLabel (native)', () => {
  it('is 14px medium, 4 above its control, with the mark in the error ink', () => {
    render(<FormLabel required dataTestId="l">Nome</FormLabel>);
    const label = screen.getByTestId('l');
    expect(label).toHaveTextContent('Nome *');
    expect(label.style).toMatchObject({ fontSize: '14px', fontWeight: '500', marginBottom: '4px' });
    expect(label.style.color).toBe(drawn(theme.palette.text.primary));
    expect(screen.getByText('*').style.color).toBe(drawn(errorTextInk(theme)));
  });

  it('wraps a long label, the mark after its last word', () => {
    render(<FormLabel required dataTestId="l">{LONG_LABEL}</FormLabel>);
    expect(screen.getByTestId('l')).toHaveTextContent(`${LONG_LABEL} *`);
    expect(screen.getByTestId('l').style.whiteSpace).not.toBe('nowrap');
  });

  it('is not pressable with no htmlFor, nor outside a form control', () => {
    render(<><FormLabel dataTestId="a">A</FormLabel><FormLabel htmlFor="b" dataTestId="b">B</FormLabel></>);
    for (const id of ['a', 'b']) expect(screen.getByTestId(id)).not.toHaveAttribute('tabindex');
  });
});

describe('FormControl and FormMessage (native)', () => {
  it('reads the message to a NumberField whose suffix describes it too', () => {
    const field = (suffix?: string): React.JSX.Element => (
      <FormControl>
        <NumberField id="n" aria-describedby="m" suffix={suffix} value={5} onChange={vi.fn()} />
        <FormMessage id="m">Erro</FormMessage>
      </FormControl>
    );
    const { rerender } = render(field('min'));
    expect(fieldProps.last.accessibilityHint).toBe('Erro');
    const suffixId = screen.getByText('min').id;
    expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-describedby', `m ${suffixId}`);
    rerender(field());
    expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-describedby', 'm');
  });

  it('joins a label, a field and its message on its own', async () => {
    render(
      <FormControl dataTestId="c">
        <FormLabel htmlFor="cep">CEP</FormLabel>
        <Input id="cep" aria-describedby="cep-status" />
        <FormMessage id="cep-status" error dataTestId="m">CEP {'inválido'}</FormMessage>
      </FormControl>,
    );
    fireEvent.click(screen.getByText('CEP'));
    await waitFor(() => expect(screen.getByTestId('input')).toHaveFocus());
    expect(fieldProps.last.accessibilityHint).toBe('CEP inválido');
    expect(screen.getByTestId('m')).toHaveAttribute('id', 'cep-status');
    expect(screen.getByTestId('input')).toHaveAttribute('aria-describedby', 'cep-status');
  });

  it("keeps the field's own label, accessible name and hint over the ones around it", () => {
    const control = (props: React.ComponentProps<typeof Input>): React.JSX.Element => (
      <FormControl>
        <FormLabel htmlFor="cep">CEP</FormLabel>
        <Input id="cep" aria-describedby="s" {...props} />
        <FormMessage id="s">Oito números</FormMessage>
      </FormControl>
    );
    const { rerender } = render(control({ label: 'Do campo', accessibilityHint: 'Dica' }));
    expect(fieldProps.last).toMatchObject({ 'aria-label': 'Do campo', accessibilityHint: 'Dica' });
    rerender(control({ 'aria-label': 'Do chamador' }));
    expect(fieldProps.last['aria-label']).toBe('Do chamador');
    rerender(control({ accessibilityLabel: 'Do chamador' }));
    expect(fieldProps.last['aria-label']).toBeUndefined();
  });

  it('fills its row unless told not to', () => {
    render(<><FormControl dataTestId="a">{FIELD}</FormControl><FormControl fullWidth={false} dataTestId="b">{FIELD}</FormControl></>);
    expect(screen.getByTestId('a')).toHaveStyle({ width: '100%' });
    expect(screen.getByTestId('b').style.width).toBe('');
  });

  it('writes the message at 12px, 4 under the control, in the secondary ink', () => {
    render(<FormMessage dataTestId="m">Oito números</FormMessage>);
    expect(screen.getByTestId('m').style).toMatchObject({ fontSize: '12px', marginTop: '4px' });
    expect(screen.getByTestId('m').style.color).toBe(drawn(theme.palette.text.secondary));
  });

  it('writes the night inks under a dark theme', () => {
    const night = createUiTheme({ mode: 'dark' });
    render(<UiProvider theme={night}><FormMessage error dataTestId="m">Erro</FormMessage></UiProvider>);
    expect(screen.getByTestId('m').style.color).toBe(drawn(errorTextInk(night)));
  });
});

/** jsdom lays nothing out: `onLayout`'s ResizeObserver and the height it reads are supplied here. */
describe('the box round a field (native)', () => {
  const layout: { notify?: ResizeObserverCallback } = {};
  const seen = new Set<Element>();

  /** react-native-web builds one observer for every `onLayout`, on first use. */
  class LayoutObserver {
    constructor(notify: ResizeObserverCallback) {
      layout.notify = notify;
    }
    observe(target: Element): void {
      seen.add(target);
    }
    unobserve(target: Element): void {
      seen.delete(target);
    }
    disconnect(): void {}
  }

  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['FormField', <FormField key="f" name="n" label="Nome" dataTestId="box"><Input id="n" /></FormField>],
    ['FormControl', <FormControl key="c" dataTestId="box"><Input id="n" /></FormControl>],
  ] as const)('%s shrinks in a row, and never under the height its content measures', async (_name, field) => {
    render(field);
    const box = screen.getByTestId('box');
    expect(box).toHaveStyle({ flexShrink: '1', minHeight: '0px' });
    const content = box.firstElementChild as HTMLElement;
    expect(seen.has(content)).toBe(true);
    vi.spyOn(content, 'offsetHeight', 'get').mockReturnValue(66.6);
    act(() => layout.notify?.([{ target: content } as unknown as ResizeObserverEntry], {} as ResizeObserver));
    await waitFor(() => expect(box).toHaveStyle({ minHeight: '66px' }));
  });
});
