import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { errorTextInk } from './Form.ink.native';
import { Form, FormControl, FormField, FormLabel, FormMessage } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Avatar } from '../../data-display/Avatar/Avatar.native';
import { Badge } from '../../data-display/Badge/Badge.native';
import { Chip } from '../../data-display/Chip/Chip.native';
import { Progress } from '../../data-display/Progress/Progress.native';
import { ConfirmAction } from '../../feedback/ConfirmAction/ConfirmAction.native';
import { ToastProvider } from '../../feedback/Toast/index.native';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';
import { RowButton } from '../../layout/RowButton/RowButton.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/index.native';
import { Button } from '../Button/Button.native';
import { Checkbox } from '../Checkbox/Checkbox.native';
import { Input } from '../Input/Input.native';
import { NumberField } from '../NumberField/NumberField.native';
import { Switch } from '../Switch/Switch.native';
import { Toggle } from '../Toggle/Toggle.native';
import { ToggleGroup } from '../ToggleGroup/ToggleGroup.native';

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
const WORDS = 'Mesa 4';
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
  /** What the column lays out: a `display: contents` box is none, and its children stand in its place. */
  const laidOut = (): HTMLElement[] =>
    ([...column().children] as HTMLElement[]).flatMap((item) =>
      getComputedStyle(item).display === 'contents' ? ([...item.children] as HTMLElement[]) : [item],
    );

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
    const { rerender } = render(<Form dataTestId="form" variant="inline">{field}</Form>);
    expect(column().firstElementChild).toHaveStyle({ width: '100%' });
    rerender(<Form dataTestId="form">{field}</Form>);
    expect(column().firstElementChild).not.toHaveStyle({ width: '100%' });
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
    render(<Form dataTestId="form" variant="inline"><Box {...share} dataTestId="b">{WORDS}</Box><Stack {...share} dataTestId="s">{WORDS}</Stack></Form>);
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
    expect(laidOut()[0]).toBe(screen.getByTestId('over'));
    expect(screen.getByTestId('over').parentElement).toHaveStyle({ position: 'static' });
  });

  it.each([['Box', Box], ['Stack', Stack]] as const)('leaves a %s its style places over an inline form against the form too', (_name, Over) => {
    render(<Form dataTestId="form" variant="inline"><Over style={{ position: 'absolute', top: 0, bottom: 0 }} dataTestId="over" /></Form>);
    expect(laidOut()[0]).toBe(screen.getByTestId('over'));
    expect(screen.getByTestId('over').parentElement).toHaveStyle({ position: 'static' });
  });

  it('is what a box drawn over it deep in a caller\'s component is placed against', () => {
    const Over = ({ children }: React.PropsWithChildren): React.JSX.Element => <Box position="absolute" inset={0} dataTestId="over">{children}</Box>;
    render(<Form dataTestId="form" variant="inline"><Over><Input /></Over></Form>);
    const line = screen.getByTestId('over').parentElement as HTMLElement;
    expect(line.parentElement).toBe(column());
    expect(line).toHaveStyle({ position: 'static' });
  });

  /** The item of the inline form that holds a node: the line it was given, or the node itself. */
  const itemOf = (id: string): Element | undefined => laidOut().find((item) => item.contains(screen.getAllByTestId(id)[0] ?? null));
  const Theme = React.createContext('');
  const Titled = ({ children }: React.PropsWithChildren): React.JSX.Element => <FormField name="n" label="CEP" dataTestId="f">{children}</FormField>;
  const field = <Titled><Input id="n" /></Titled>;
  const Drawn = (): React.JSX.Element => <Box>{field}</Box>;
  const Labelled = ({ children }: { children: string }): React.JSX.Element => <FormField name="n" label={children} dataTestId="f"><Input id="n" /></FormField>;

  const Even = (): React.JSX.Element => <Box flex={1}>{field}</Box>;
  const Shared = ({ flex, children }: { flex?: number; children: string }): React.JSX.Element => <Box flex={flex}><Labelled>{children}</Labelled></Box>;

  it.each([
    ['a component with children', field],
    ['a context provider', <Theme.Provider key="p" value="x">{field}</Theme.Provider>],
    ['a context consumer', <Theme.Consumer key="c">{() => field}</Theme.Consumer>],
    ['a Suspense', <React.Suspense key="s" fallback={null}>{field}</React.Suspense>],
    ['a Card', <Card key="k">{field} {field}</Card>],
    ['a component that draws a Box of them', <Drawn key="d" />],
    ['a component given a share and words', <Shared key="g" flex={1}>CEP</Shared>],
    ['a component that draws a Box with a share of the line', <Even key="e" />],
    ['a component whose children are its label', <Labelled key="l">CEP</Labelled>],
    ['a provider round a Box', <Theme.Provider key="b" value="x"><Box>{field}</Box></Theme.Provider>],
    ['a FormControl that is not full width', <FormControl key="w" fullWidth={false}>{field}</FormControl>],
  ])('gives a whole line to a field of an inline form inside %s', (_name, child) => {
    render(<Form dataTestId="form" variant="inline">{child}</Form>);
    expect(itemOf('f')).toHaveStyle({ width: '100%' });
  });

  it('reads the words a component of the caller\'s holds: its button shares a line, what holds elements takes one', () => {
    const Action = ({ children }: React.PropsWithChildren): React.JSX.Element => <Button>{children}</Button>;
    render(
      <Form dataTestId="form" variant="inline">
        <Action>Buscar</Action>
        <Action><Box /> Limpar</Action>
        <Action>{2}</Action>
        <Action> <Box /></Action>
      </Form>,
    );
    expect(laidOut().map((item) => getComputedStyle(item).width === '100%')).toEqual([false, false, false, true]);
  });

  it('leaves the buttons of an inline form to share a line, an icon beside their words or not', () => {
    render(
      <Form dataTestId="form" variant="inline">
        <Button dataTestId="b">Buscar</Button>
        <Button dataTestId="t"><Box />Limpar</Button>
        <Button dataTestId="n">{2}</Button>
        {null}
      </Form>,
    );
    for (const id of ['b', 't', 'n']) expect(itemOf(id)).toBe(screen.getByTestId(id));
  });

  const pair = (one: (id: string) => React.JSX.Element): HTMLElement[] => {
    render(<Form dataTestId="form" variant="inline">{one('a')}{one('b')}</Form>);
    return laidOut();
  };

  it.each([
    ['Button with an icon alone', (id) => <Button key={id} icon={<Box />} aria-label="Buscar" />],
    ['Button with an icon as its child', (id) => <Button key={id} aria-label="Buscar"><Box /></Button>],
    ['Checkbox with no label', (id) => <Checkbox key={id} aria-label="Pago" />],
    ['Chip', (id) => <Chip key={id} label="Pago" />],
    ['Badge round a Button', (id) => <Badge key={id} badgeContent={2}><Button>Ver</Button></Badge>],
    ['Avatar', (id) => <Avatar key={id} fallback="A" />],
    ['round Progress', (id) => <Progress key={id} variant="circular" />],
    ['Toggle of an icon', (id) => <Toggle key={id} value="a" aria-label="Negrito"><Box /></Toggle>],
    ['ToggleGroup', (id) => <ToggleGroup key={id} options={[{ value: 'a', label: 'A' }]} />],
    ['Button inside a provider', (id) => <Theme.Provider key={id} value="x"><><Button>Ver</Button>{null}</></Theme.Provider>],
    ['Button inside a Suspense', (id) => <React.Suspense key={id} fallback={null}><Button>Ver</Button></React.Suspense>],
  ] as [string, (id: string) => React.JSX.Element][])('lets two of a kind share a line of an inline form: %s', (_name, one) => {
    const items = pair(one);
    expect(items).toHaveLength(2);
    for (const item of items) expect(item).not.toHaveStyle({ width: '100%', position: 'static' });
  });

  it.each([
    ['Input', (id) => <Input key={id} aria-label="CEP" />],
    ['Checkbox with its label', (id) => <Checkbox key={id} label="Pago" />],
    ['Switch', (id) => <Switch key={id} aria-label="Pago" />],
    ['full-width Button', (id) => <Button key={id} fullWidth>Buscar</Button>],
    ['Card of words', (id) => <Card key={id}>{WORDS}</Card>],
    ['RowButton of words', (id) => <RowButton key={id} aria-label="Mesa" onClick={vi.fn()}>{WORDS}</RowButton>],
    ['straight Progress', (id) => <Progress key={id} />],
    ['component that holds elements', (id) => <Titled key={id}><Input /></Titled>],
  ] as [string, (id: string) => React.JSX.Element][])('gives each of a kind its own line of an inline form: %s', (_name, one) => {
    const items = pair(one);
    expect(items).toHaveLength(2);
    for (const item of items) expect(item).toHaveStyle({ width: '100%', position: 'static' });
  });

  it('lays out each child of a provider of an inline form on its own, and a Suspense fallback too', () => {
    const Waiting = (): React.JSX.Element => {
      throw new Promise<void>(() => undefined);
    };
    render(
      <Form dataTestId="form" variant="inline">
        <Theme.Provider value="x"><Button>Ver</Button><Box /></Theme.Provider>
        <ToastProvider><Button>Ver</Button><Box /></ToastProvider>
        <React.Suspense fallback={<><Button>Ver</Button><Box /></>}><Waiting /></React.Suspense>
      </Form>,
    );
    const whole = laidOut().map((item) => getComputedStyle(item).width === '100%');
    expect(whole).toEqual([false, true, false, true, false, true]);
  });

  it('gives the whole line to the fields an inline form holds itself, never to one deeper', () => {
    const field = (id: string): React.JSX.Element => <FormField name={id} dataTestId={id}><Input id={id} /></FormField>;
    const Own = (): React.JSX.Element => field('own');
    render(
      <Form dataTestId="form" variant="inline">
        <>{field('direct')}</>
        <Own />
        <Stack direction="row">{field('row')}<Box flex={1}>{field('boxed')}</Box></Stack>
        <Box><Box>{field('deep')}</Box></Box>
      </Form>,
    );
    for (const id of ['direct', 'own']) expect(itemOf(id)).toHaveStyle({ width: '100%' });
    for (const id of ['row', 'boxed', 'deep']) expect(screen.getByTestId(id)).not.toHaveStyle({ width: '100%' });
  });

  it('hands its ref, style and view props to the outer view', () => {
    const ref = React.createRef<never>();
    render(<Form ref={ref} dataTestId="form" style={{ padding: 7 }} aria-label="Cliente">{FIELD}</Form>);
    expect(ref.current).toBe(screen.getByTestId('form'));
    expect(screen.getByRole('form', { name: 'Cliente' })).toHaveStyle({ padding: '7px' });
  });
});

/** What a `ConfirmAction` says of its own. */
const COPY = { cancel: 'Cancelar', defaultError: 'Erro', irreversible: 'Sem volta', typeToConfirm: (word: string): string => word };

describe('what a child of an inline form keeps while the line it is given changes (native)', () => {
  /** A field of the caller's: its line is measured until its children hold words, then shared. */
  const Noted = ({ children }: React.PropsWithChildren): React.JSX.Element => (
    <FormField name="n" error={children ? 'Obrigatório' : undefined}><Input id="n" dataTestId="n" /></FormField>
  );
  const inline = (child: React.ReactNode): React.JSX.Element => <Form dataTestId="form" variant="inline">{child}</Form>;
  const input = (): HTMLInputElement => screen.getByRole('textbox');
  const Theme = React.createContext('');

  it.each([
    ["a caller's field given words, then none", <Noted key="c">{null}</Noted>, <Noted key="c">Obrigatório</Noted>],
    ['an Input made as wide as its content, then full', <Input key="c" fullWidth />, <Input key="c" fullWidth={false} />],
    ['an Input made full width, then not', <Input key="c" fullWidth={false} />, <Input key="c" fullWidth />],
    ['a Box of a field placed over the form, then not', <Box key="c"><Input /></Box>, <Box key="c" position="absolute"><Input /></Box>],
  ])('keeps the typed text and the focus of %s', async (_name, before, after) => {
    const { rerender } = render(inline(before));
    const typed = input();
    // Through the prototype: the flakiness lint flags `.focus()` (as the Tabs tests do).
    act(() => HTMLElement.prototype.focus.call(typed));
    await waitFor(() => expect(typed).toHaveFocus());
    fireEvent.change(typed, { target: { value: 'Ana' } });
    for (const child of [after, before]) {
      rerender(inline(child));
      expect(input()).toBe(typed);
      expect(typed).toHaveValue('Ana');
      await waitFor(() => expect(typed).toHaveFocus());
    }
  });

  it.each([
    ['a field, then a fragment of it', <Input key="a" />, <><Input key="a" /></>],
    ['a field, then a fragment of it and another child', <Input key="a" />, <><Input key="a" /><Text key="b">x</Text></>],
    ['a list, then a fragment of the same', [<Text key="a">x</Text>, <Input key="b" />], <><Text key="a">x</Text><Input key="b" /></>],
    ['a list in a slot, then a fragment there', <><Text>t</Text>{[<Input key="b" />]}</>, <><Text>t</Text><><Input key="b" /></></>],
    [
      'the children of a provider, then a fragment of them',
      <Theme.Provider key="p" value="x"><Text>x</Text><Input /></Theme.Provider>,
      <Theme.Provider key="p" value="x"><><Text>x</Text><Input /></></Theme.Provider>,
    ],
  ] as [string, React.ReactNode, React.ReactNode][])('keeps a field where React does when its children are given another way: %s', (_name, before, after) => {
    const { rerender } = render(inline(before));
    const typed = input();
    fireEvent.change(typed, { target: { value: 'Ana' } });
    for (const children of [after, before]) {
      rerender(inline(children));
      expect(input()).toBe(typed);
      expect(typed).toHaveValue('Ana');
    }
  });

  it('keeps the dialog of a ConfirmAction open while its trigger turns full width, and back', () => {
    const guarded = (wide: boolean): React.JSX.Element => inline(
      <ConfirmAction title="Excluir a mesa?" entityName="Mesa 4" confirmText="Excluir" errorText="Erro" copy={COPY} onConfirm={vi.fn()}>
        {(ask) => <Button fullWidth={wide} onClick={ask}>Abrir</Button>}
      </ConfirmAction>,
    );
    const { rerender } = render(guarded(false));
    fireEvent.click(screen.getByText('Abrir'));
    const dialog = screen.getByText('Excluir a mesa?');
    for (const wide of [true, false]) {
      rerender(guarded(wide));
      expect(screen.getByText('Excluir a mesa?')).toBe(dialog);
    }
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
describe('what the form measures (native)', () => {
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

  const measure = (target: Element): void =>
    act(() => layout.notify?.([{ target } as unknown as ResizeObserverEntry], {} as ResizeObserver));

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
    measure(content);
    await waitFor(() => expect(box).toHaveStyle({ minHeight: '66px' }));
  });

  /** jsdom reads no `margin-inline-end`, so the class react-native-web gives it is read. */
  const takenBack = (line: HTMLElement): boolean => line.className.includes('marginInlineEnd');

  /** What the web gives an empty child is no line: the margin takes back the width of the one it was given. */
  it('gives an empty line its room back once its child shares a line, and measures it anew after', async () => {
    const Noted = (_: React.PropsWithChildren): null => null;
    const form = (child: React.ReactNode): React.JSX.Element => <Form dataTestId="form" variant="inline">{child}</Form>;
    const { rerender } = render(form(<Noted key="c" />));
    const line = screen.getByTestId('form').firstElementChild?.firstElementChild as HTMLElement;
    measure(line);
    await waitFor(() => expect(takenBack(line)).toBe(true));
    rerender(form(<Noted key="c">{WORDS}</Noted>));
    expect(line).toHaveStyle({ display: 'contents' });
    expect(takenBack(line)).toBe(false);
    rerender(form(<Noted key="c" />));
    expect(screen.getByTestId('form').firstElementChild?.firstElementChild).toBe(line);
    expect(line).toHaveStyle({ width: '100%', position: 'static' });
    expect(takenBack(line)).toBe(false);
    measure(line);
    await waitFor(() => expect(takenBack(line)).toBe(true));
  });

  it('gives an empty line no room only while what it holds may draw nothing, with no new measure', async () => {
    const Nothing = (): null => null;
    const form = (held: React.ReactNode): React.JSX.Element => (
      <Form dataTestId="form" variant="inline">
        <ConfirmAction title="Excluir a mesa?" entityName="Mesa 4" confirmText="Excluir" errorText="Erro" copy={COPY} onConfirm={vi.fn()}>
          {() => held}
        </ConfirmAction>
      </Form>
    );
    const { rerender } = render(form(<Box />));
    const line = screen.getByTestId('form').firstElementChild?.firstElementChild as HTMLElement;
    measure(line);
    rerender(form(<Nothing />));
    await waitFor(() => expect(takenBack(line)).toBe(true));
    rerender(form(<Box />));
    expect(takenBack(line)).toBe(false);
  });

  it("gives a component of the caller's a line of an inline form only while it draws something", async () => {
    const Late = ({ drawn: open }: { drawn: boolean }): React.JSX.Element | null => (open ? <Input id="late" /> : null);
    const form = (open: boolean): React.JSX.Element => <Form dataTestId="form" variant="inline"><Late drawn={open} /></Form>;
    const { rerender } = render(form(false));
    const line = screen.getByTestId('form').firstElementChild?.firstElementChild as HTMLElement;
    const tall = vi.spyOn(line, 'offsetHeight', 'get');
    const measures = async (height: number, margin: boolean): Promise<void> => {
      tall.mockReturnValue(height);
      measure(line);
      await waitFor(() => expect(takenBack(line)).toBe(margin));
      expect(line).toHaveStyle({ width: '100%', position: 'static', alignSelf: 'flex-start' });
    };
    expect(seen.has(line)).toBe(true);
    // Whole on the first frame, so a field does not flicker.
    expect(line).toHaveStyle({ width: '100%' });
    expect(takenBack(line)).toBe(false);
    await measures(0, true);
    rerender(form(true));
    await measures(40, false);
    rerender(form(false));
    await measures(0, true);
  });
});
