import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Label } from './Label.native';
import type { LabelProps } from './Label.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';
import { Checkbox } from '../Checkbox/Checkbox.native';
import { FormControl } from '../Form/index.native';
import { Input } from '../Input/Input.native';
import { NumberField } from '../NumberField/NumberField.native';

/** The native label at work: naming and focusing its field, long words, every surface and state. */
const meta: Meta<typeof Label> = {
  title: 'Form/Label/Native',
  component: Label,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Label'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const LONG = 'Nome completo do responsável pelo recebimento da encomenda no endereço de entrega';
const EMAIL = 'financeiro.contasapagar@restaurantesaborcaseiro.com.br';

const styles = StyleSheet.create({ page: { padding: 16, gap: 16, minHeight: 844 }, phone: { width: 288, gap: 16 }, tight: { height: 60 } });

function Page({ children }: React.PropsWithChildren): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.page, { backgroundColor: theme.palette.background.default }]}>{children}</View>;
}

function Fields(): React.JSX.Element {
  const [people, setPeople] = React.useState<number | null>(2);
  return (
    <Page>
      <FormControl>
        <Label htmlFor="cep" required helperText="São oito números" dataTestId="cep-label">CEP</Label>
        <Input id="cep" fullWidth testID="cep" />
      </FormControl>
      <FormControl>
        <Label htmlFor="pessoas" dataTestId="pessoas-label">Pessoas na mesa</Label>
        <NumberField id="pessoas" value={people} onChange={setPeople} testID="pessoas" />
      </FormControl>
      <FormControl>
        <Label htmlFor="nome" weight="medium" dataTestId="nome-label">{LONG}</Label>
        <Input id="nome" fullWidth testID="nome" />
      </FormControl>
      <FormControl>
        <Label htmlFor="busca" srOnly>Buscar no cardápio</Label>
        <Input id="busca" fullWidth placeholder="Buscar" testID="busca" />
      </FormControl>
    </Page>
  );
}

export const NamesAndFocusesItsField: Story = {
  render: () => <Fields />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // A field answers its label once its effects have run, after the first paint: it has the label's name by then.
    await canvas.findByRole('textbox', { name: 'CEP *' });
    for (const id of ['cep', 'pessoas', 'nome']) {
      await userEvent.click(canvas.getByTestId(`${id}-label`));
      await waitFor(() => expect(canvas.getByTestId(id)).toHaveFocus());
    }
    await expect(canvas.getByRole('textbox', { name: 'CEP *' })).toBe(canvas.getByTestId('cep'));
    await expect(canvas.getByRole('textbox', { name: 'Buscar no cardápio' })).toBe(canvas.getByTestId('busca'));
  },
};

export const LongWords: Story = {
  render: () => (
    <Page>
      <Label variant="outlined" dataTestId="wrapped">{LONG}</Label>
      <Label variant="outlined" truncate required dataTestId="cut">{LONG}</Label>
      <Label variant="outlined" loading required helperText={LONG}>{LONG}</Label>
      <Stack direction="row" gap={2}>
        <Box flex={1}><Label variant="filled" truncate>{LONG}</Label></Box>
        <Box flex={1}><Label variant="filled">Andar</Label></Box>
      </Stack>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heightOf = (id: string): number => canvas.getByTestId(id).getBoundingClientRect().height;
    // One line of `md` (24) between its paddings (6 and 6) and borders (1 and 1).
    await expect(heightOf('cut')).toBeCloseTo(38, 0);
    // The mark stays beside the cut words, inside the box.
    const box = canvas.getByTestId('cut').getBoundingClientRect();
    await expect(within(canvas.getByTestId('cut')).getByText('*').getBoundingClientRect().right).toBeLessThanOrEqual(box.right);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  },
};

const VARIANTS = ['default', 'filled', 'outlined', 'glass', 'gradient', 'minimal'] as const;
const LONG_SHAPES: Array<[string, LabelProps]> = [
  ...VARIANTS.map((variant): [string, LabelProps] => [variant, { variant }]),
  ['press', { onClick: () => undefined }],
  ['marked', { variant: 'outlined', required: true, loading: true, icon: '#', align: 'center' }],
  ['cut', { variant: 'outlined', nowrap: true }],
  ['small', { size: 'xs' }],
  ['large', { size: 'xl' }],
];

/** The rectangles a word is drawn in: two when it is broken. */
function linesOfWords(element: HTMLElement): number[] {
  const text = element.firstChild!;
  return [...text.textContent!.matchAll(/\S+/g)].map(({ index, 0: word }) => {
    const range = document.createRange();
    range.setStart(text, index);
    range.setEnd(text, index + word.length);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
  });
}

const SQUEEZED = ['Rua e número', 'Nome do responsável', 'É mês', 'Acompanhamento do pedido', 'WWW com mamão', 'ESTABELECIMENTO COMERCIAL'];
/** What is drawn beside or in the words, and so changes the width they need. */
const SQUEEZED_SHAPES: LabelProps[] = [
  { required: true },
  { weight: 'bold' },
  { loading: true, variant: 'outlined' },
  { transform: 'uppercase', icon: '#' },
];

/** Long words give way beside a control in the width of a 320 phone; no word is broken beside a field that never gives way. */
export const BesideAControl: Story = {
  render: () => (
    <Page>
      <View style={styles.phone} testID="phone">
        {[LONG, EMAIL].flatMap((words) =>
          LONG_SHAPES.map(([name, shape]) => (
            <Stack key={`${name}-${words}`} direction="row" gap={1} align="center" dataTestId="row">
              <Label {...shape}>{words}</Label>
              <Checkbox />
            </Stack>
          )),
        )}
        <Label variant="outlined" required dataTestId="email">{EMAIL}</Label>
        <Stack align="start"><Label dataTestId="alone">CEP</Label></Stack>
        <Stack direction="row" gap={1}>
          <Label dataTestId="beside">CEP</Label>
          <FormControl><Input fullWidth /></FormControl>
        </Stack>
        {(['xs', 'md', 'xl'] as const).flatMap((size) =>
          SQUEEZED.flatMap((words) =>
            SQUEEZED_SHAPES.map((shape, index) => (
              <Stack key={`${size}-${words}-${index}`} direction="row" gap={1}>
                <Label size={size} {...shape} dataTestId="held">{words}</Label>
                <Input fullWidth />
              </Stack>
            )),
          ),
        )}
        <View style={styles.tight}>
          <Label dataTestId="squeezed">{LONG}</Label>
          <Label dataTestId="below">{LONG}</Label>
        </View>
        <View style={styles.tight}>
          <Label dataTestId="element"><Text>{LONG}</Text></Label>
          <Label dataTestId="below-element">{LONG}</Label>
        </View>
      </View>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const box = (id: string): DOMRect => canvas.getByTestId(id).getBoundingClientRect();
    for (const inside of [...canvas.getAllByTestId('row'), canvas.getByTestId('email')].flatMap((row) => [...row.querySelectorAll('*')]).filter((part) => !part.closest('[aria-hidden]'))) {
      // The first frame has whole words: a tight row is in its place one frame later.
      await waitFor(() => expect(inside.getBoundingClientRect().right).toBeLessThanOrEqual(box('phone').right));
    }
    for (const words of canvas.getAllByText(EMAIL)) {
      await expect(words.getBoundingClientRect().right).toBeLessThanOrEqual(words.parentElement!.getBoundingClientRect().right);
    }
    await expect([box('beside').width, canvas.getAllByText('CEP')[1]!.getBoundingClientRect().height]).toEqual([box('alone').width, 24]);
    for (const words of SQUEEZED.flatMap((text) => canvas.getAllByText(text))) {
      await waitFor(() => expect([words.textContent, words.parentElement!.offsetHeight > parseFloat(getComputedStyle(words).lineHeight) + 1]).toEqual([words.textContent, true]));
      await expect(linesOfWords(words).every((lines) => lines === 1)).toBe(true);
    }
    // The room held is what the widest word needs, not more: each label is as wide as a browser's own `min-content`.
    for (const held of canvas.getAllByTestId('held')) {
      const { width } = held.getBoundingClientRect();
      held.style.minWidth = 'min-content';
      held.style.width = 'min-content';
      const least = held.getBoundingClientRect().width;
      held.style.minWidth = '';
      held.style.width = '';
      await expect(width - least).toBeLessThanOrEqual(4);
    }
    // A column too short for them squashes none.
    await waitFor(() => expect(box('below-element').top).toBeGreaterThanOrEqual(within(canvas.getByTestId('element')).getByText(LONG).getBoundingClientRect().bottom));
    await waitFor(() => expect(box('below').top).toBeGreaterThanOrEqual(within(canvas.getByTestId('squeezed')).getByText(LONG).getBoundingClientRect().bottom));
  },
};

const COLORS = ['neutral', 'primary', 'success', 'warning', 'danger'] as const;

export const SurfacesAndStates: Story = {
  render: () => (
    <Page>
      {VARIANTS.map((variant) => (
        <Stack key={variant} direction="row" gap={1} wrap>
          {COLORS.map((color) => <Label key={color} variant={variant} color={color} size="sm" required>{variant}</Label>)}
        </Stack>
      ))}
      <Stack align="start" gap={2}>
        <Label variant="outlined" error helperText="CEP inválido">Com erro</Label>
        <Label variant="outlined" disabled>Desabilitado</Label>
        <Label variant="outlined" loading>Carregando</Label>
        <Label glow color="primary">Com brilho</Label>
      </Stack>
    </Page>
  ),
};
