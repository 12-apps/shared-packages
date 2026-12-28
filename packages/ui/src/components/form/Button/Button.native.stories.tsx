import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';
import { Box } from '../../layout/Box/Box.native';
import { softGround } from '../../../button-extras/index.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { FormHoldProvider, useFormHold } from '../FormHold/FormHold';

/** The native button while it waits: held by its form, sending, loading, disabled. */
const meta: Meta<typeof Button> = {
  title: 'Form/Button/Native',
  component: Button,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Button'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const LONG = 'Enviando a foto do prato principal do dia para o cardápio · cerca de 5 segundos';

const styles = StyleSheet.create({ page: { padding: 16, gap: 12, minHeight: 844 }, title: { fontSize: 12 } });

function Page({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.page, { backgroundColor: theme.palette.background.default }]}>{children}</View>;
}

function Row({ title, ...props }: ButtonProps & { title: string }): React.JSX.Element {
  const color = useUiTheme().palette.text.secondary;
  return (
    <View>
      <Text style={[styles.title, { color }]}>{title}</Text>
      <Button {...props} />
    </View>
  );
}

function Upload(): null {
  useFormHold('photo', true);
  return null;
}

/** Each fraction, the spinner, and the states `progress` wins over. */
export const Progress: Story = {
  render: () => (
    <Page>
      <Row title="0%" dataTestId="p0" progress={{ fraction: 0, label: 'Enviando foto · 0%' }} />
      <Row title="50%" dataTestId="p50" progress={{ fraction: 0.5, label: 'Enviando foto · ~5 s' }} />
      <Row title="100%" dataTestId="p100" progress={{ fraction: 1, label: 'Enviando foto · 100%' }} />
      <Row title="Sem fração" dataTestId="none" progress={{ fraction: null, label: 'Salvando foto…' }} />
      <Row title="Desabilitado" dataTestId="off" disabled progress={{ fraction: 0.5, label: 'Enviando foto · ~5 s' }} />
      <Row title="Outra cor" dataTestId="green" color="success" variant="outline" progress={{ fraction: 0.5, label: 'Enviando foto · ~5 s' }} />
      <Row title="Texto longo" dataTestId="long" fullWidth progress={{ fraction: 0.5, label: LONG }} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const half = canvas.getByTestId('p50').getBoundingClientRect();
    await expect(canvas.getByTestId('p50-progress-fill').getBoundingClientRect().width).toBeCloseTo(half.width / 2, 0);
    await expect(canvas.getByTestId('none-progress-spinner')).toBeVisible();
    const long = canvas.getByTestId('long');
    await expect(long.scrollWidth).toBeLessThanOrEqual(long.clientWidth);
    await expect(canvas.getByText(LONG).getBoundingClientRect().height).toBeLessThanOrEqual(long.getBoundingClientRect().height);
  },
};

const pressed = fn();

/** Only the submit is held; the button beside it stays live. */
export const HeldByItsForm: Story = {
  render: () => (
    <Page>
      <FormHoldProvider>
        <Upload />
        <Row title="Salvar, preso pela foto" type="submit" dataTestId="save" onPress={pressed}>
          Salvar
        </Row>
        <Row title="Contorno, preso" type="submit" variant="outline" dataTestId="save-outline" onPress={pressed}>
          Salvar rascunho
        </Row>
        <Row title="Cancelar, livre" type="button" variant="outline" dataTestId="cancel" onPress={pressed}>
          Cancelar
        </Row>
      </FormHoldProvider>
      <Row title="Salvar, livre" type="submit" dataTestId="free">
        Salvar
      </Row>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    pressed.mockClear();
    // The field registers its hold in an effect, so the first frame is not held yet.
    await waitFor(() => expect(canvas.getByTestId('save')).toHaveAttribute('aria-disabled', 'true'));
    await expect(canvas.getByTestId('save').getBoundingClientRect().width).toBe(canvas.getByTestId('free').getBoundingClientRect().width);
    await userEvent.click(canvas.getByTestId('cancel'));
    await expect(pressed).toHaveBeenCalledTimes(1);
  },
};

function Loader(): React.JSX.Element {
  const [loading, setLoading] = React.useState(false);
  return (
    <>
      <Row title="Começa a carregar" dataTestId="loader" loading={loading}>
        Finalizar pedido
      </Row>
      <Button dataTestId="start" variant="outline" onPress={() => setLoading(true)}>
        Iniciar
      </Button>
    </>
  );
}

/** Loading takes no width. */
export const KeepsItsWidth: Story = {
  render: () => (
    <Page>
      <Loader />
      <Row title="Desabilitado" disabled>
        Finalizar pedido
      </Row>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const { width } = canvas.getByTestId('loader').getBoundingClientRect();
    await userEvent.click(canvas.getByTestId('start'));
    await expect(await canvas.findByTestId('loader-loading')).toBeVisible();
    await expect(canvas.getByTestId('loader').getBoundingClientRect().width).toBe(width);
  },
};

const GROUNDS = ['soft-success', 'soft-warning', 'soft-danger', 'soft-info'] as const;

/**
 * `ground` (FUT-7256): on a soft ground the label keeps 4.5:1 and the
 * outline's edge 3:1, at rest and while pressed. A solid button ignores it.
 */
export const OnSoftGround: Story = {
  render: () => (
    <Page>
      {GROUNDS.map((ground) => (
        <Box key={ground} direction="row" gap={1} p={2} bg={ground} radius="md" align="center" wrap dataTestId={`ground-${ground}`}>
          <Button variant="outline" ground={softGround(ground)} dataTestId={`${ground}-outline`}>
            Atendido
          </Button>
          <Button variant="outline" color="warning" ground={softGround(ground)}>
            Conta
          </Button>
          <Button variant="text" ground={softGround(ground)}>
            Detalhes
          </Button>
          <Button variant="solid" color="success" ground={softGround(ground)}>
            Estou indo
          </Button>
        </Box>
      ))}
    </Page>
  ),
};

/** `flex={1}`: the button takes the room its neighbour leaves in the row, and the neighbour keeps its whole label. */
export const FlexInARow: Story = {
  render: () => (
    <Box direction="row" gap={1} width={320} dataTestId="flex-row">
      <Button variant="outline" dataTestId="flex-neighbour">
        Fechar
      </Button>
      <Button flex={1} dataTestId="flex-grows">
        Imprimir
      </Button>
    </Box>
  ),
};
