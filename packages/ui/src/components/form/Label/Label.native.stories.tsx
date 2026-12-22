import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Label } from './Label.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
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

const styles = StyleSheet.create({ page: { padding: 16, gap: 16, minHeight: 844 } });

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
