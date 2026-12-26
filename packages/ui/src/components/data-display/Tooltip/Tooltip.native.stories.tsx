import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { useWindowDimensions } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Tooltip } from './Tooltip.native';
import { PT_BR_UPLOAD_BUTTON_COPY } from '../../../pt-BR';
import { Button } from '../../form/Button/Button.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { HeaderButton } from '../../form/HeaderButton/HeaderButton.native';
import { RadioGroup } from '../../form/RadioGroup/RadioGroup.native';
import { Select } from '../../form/Select/Select.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Toggle } from '../../form/Toggle/Toggle.native';
import { ToggleGroup } from '../../form/ToggleGroup/ToggleGroup.native';
import { UploadButton } from '../../form/UploadButton/UploadButton.native';
import { Box } from '../../layout/Box/Box.native';
import { BoxLink } from '../../layout/BoxLink/BoxLink.native';
import { RowButton } from '../../layout/RowButton/RowButton.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { TargetCard } from '../../layout/TargetCard/TargetCard.native';
import { Link } from '../../navigation/Link/Link.native';
import { RecordingRouter } from '../../navigation/Link/Link.stories.fixture';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/** The native tooltip: its triggers, its looks, long text and the window's edges. */
const meta: Meta<typeof Tooltip> = {
  title: 'Overlays/Tooltip/Native',
  component: Tooltip,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Tooltip'],
  decorators: [
    (Story) => (
      <PortalHost>
        <Story />
      </PortalHost>
    ),
  ],
};

export default meta;
type Story = StoryObj;

const HINT = 'Mesa sem pedidos em aberto';
const LONG =
  'Esta mesa não pode ser impressa porque ainda não há nenhum pedido lançado nela. Lance um pedido e tente de novo.';

const open = async (testId: string, canvasElement: HTMLElement): Promise<HTMLElement> => {
  await userEvent.click(within(canvasElement).getByTestId(`${testId}-trigger`));
  return within(document.body).findByTestId(`${testId}-content`);
};

/** A row that cannot be pressed opens on a tap and closes on the next; a button keeps its own tap. */
export const Triggers: Story = {
  render: () => (
    <Box p={2}>
      <Stack gap={2}>
        <Tooltip title={HINT} dataTestId="row">
          <Box p={1}>
            <Text color="neutral">Imprimir a conta da mesa 4</Text>
          </Box>
        </Tooltip>
        <Tooltip title="Fecha a conta da mesa" dataTestId="button">
          <Button onClick={() => undefined}>Fechar conta</Button>
        </Tooltip>
        <Tooltip title={LONG} dataTestId="disabled">
          <Button disabled>Imprimir</Button>
        </Tooltip>
      </Stack>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const bubble = await open('row', canvasElement);
    await expect(bubble).toHaveTextContent(HINT);
    await userEvent.click(within(canvasElement).getByTestId('row-trigger'));
    await waitFor(() => expect(within(document.body).queryByTestId('row-content')).toBeNull());
  },
};

/** A caller that holds the bubble and shuts it while its own panel is open. */
function HeldOverAPanel(): React.JSX.Element {
  const [hint, setHint] = React.useState(false);
  const [panel, setPanel] = React.useState(false);
  return (
    <Box p={2}>
      <Stack gap={2}>
        <Tooltip
          title={HINT}
          dataTestId="held"
          open={hint && !panel}
          onOpen={() => setHint(true)}
          onClose={() => setHint(false)}
        >
          <Box p={1}>
            <Text color="neutral">Mesa 4</Text>
          </Box>
        </Tooltip>
        <Button onClick={() => setPanel(!panel)}>{panel ? 'Fechar painel' : 'Abrir painel'}</Button>
        {panel ? <Text>Painel da mesa 4</Text> : null}
      </Stack>
    </Box>
  );
}

/** `open` held by the caller: a tap only asks, and the caller shuts the bubble under its panel. */
export const HeldByTheCaller: Story = {
  render: () => <HeldOverAPanel />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bubble = await open('held', canvasElement);
    await expect(bubble).toHaveTextContent(HINT);
    await userEvent.click(canvas.getByText('Abrir painel'));
    await expect(await canvas.findByText('Painel da mesa 4')).toBeInTheDocument();
    await waitFor(() => expect(within(document.body).queryByTestId('held-content')).toBeNull());
  },
};

const press = (): void => undefined;

/** Controls that keep their own tap: a hold opens the hint and does not press. */
export const LiveControls: Story = {
  render: () => (
    <RecordingRouter>
      <Box p={2}>
        <Stack gap={2}>
          <Tooltip title="Deixa o texto em negrito" dataTestId="toggle">
            <Toggle value="bold" onChange={press}>
              Negrito
            </Toggle>
          </Tooltip>
          <Tooltip title={HINT} dataTestId="row-button">
            <RowButton aria-label="Mesa 4" onClick={press}>Mesa 4</RowButton>
          </Tooltip>
          <Tooltip title="Imprime a conta da mesa" dataTestId="header-button">
            <HeaderButton text="Imprimir" icon="⎙" onClick={press} />
          </Tooltip>
          <Tooltip title="Abre a lista de mesas" dataTestId="link">
            <Link to="/mesas" appearance="button">
              Mesas
            </Link>
          </Tooltip>
          <Tooltip title="Abre as mesas do salão" dataTestId="card">
            <TargetCard heading="Salão" onClick={press} />
          </Tooltip>
          <Tooltip title="Escolhe o período" dataTestId="group">
            <ToggleGroup
              options={[
                { value: 'day', label: 'Dia' },
                { value: 'month', label: 'Mês' },
              ]}
              value="day"
              onChange={press}
            />
          </Tooltip>
          <Tooltip title="Toca um som a cada pedido" dataTestId="switch">
            <Switch label="Som" checked onChange={press} />
          </Tooltip>
          <Tooltip title="Imprime a via da cozinha" dataTestId="checkbox">
            <Checkbox label="Via da cozinha" checked onChange={press} />
          </Tooltip>
          <Tooltip title="Onde o pedido é servido" dataTestId="radio">
            <RadioGroup value="table" options={[{ value: 'table', label: 'Na mesa' }]} onChange={press} />
          </Tooltip>
          <Tooltip title="Escolhe o salão" dataTestId="select">
            <Select aria-label="Salão" value="inside" options={[{ value: 'inside', label: 'Interno' }]} />
          </Tooltip>
          <Tooltip title="Abre a lista de mesas" dataTestId="box-link">
            <BoxLink to="/mesas">Ver mesas</BoxLink>
          </Tooltip>
          <Tooltip title="Envia uma foto do prato" dataTestId="upload">
            <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={press} pickFiles={async () => []} />
          </Tooltip>
        </Stack>
      </Box>
    </RecordingRouter>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // One `setup` for both: a second one does not know the button is down, and sends no release.
    const user = userEvent.setup();
    const link = canvas.getByText('Mesas');
    await user.pointer({ keys: '[MouseLeft>]', target: link });
    const bubble = await within(document.body).findByTestId('link-content');
    await user.pointer({ keys: '[/MouseLeft]', target: link });
    await waitFor(() => expect(bubble).toBeVisible());
    await expect(canvas.getByTestId('router-last')).toHaveTextContent('nowhere yet');
  },
};

/** The three looks and the three sizes, one open at a time. */
export const Looks: Story = {
  render: () => (
    <Box p={2}>
      <Stack gap={2}>
        {(['default', 'dark', 'light'] as const).map((variant) => (
          <Tooltip key={variant} title={HINT} variant={variant} dataTestId={variant}>
            <Box p={1}>
              <Text>{`Aparência ${variant}`}</Text>
            </Box>
          </Tooltip>
        ))}
        {(['sm', 'md', 'lg'] as const).map((size) => (
          <Tooltip key={size} title={HINT} size={size} dataTestId={size}>
            <Box p={1}>
              <Text>{`Tamanho ${size}`}</Text>
            </Box>
          </Tooltip>
        ))}
      </Stack>
    </Box>
  ),
};

const CORNERS = [
  { name: 'top-left', label: 'Alto esquerda', at: { top: 8, left: 8 } },
  { name: 'top-right', label: 'Alto direita', at: { top: 8, right: 8 } },
  { name: 'bottom-left', label: 'Baixo esquerda', at: { bottom: 8, left: 8 } },
  { name: 'bottom-right', label: 'Baixo direita', at: { bottom: 8, right: 8 } },
] as const;

/** A screen the size of the window, so a corner of it is a corner of the window. */
function Corners(): React.JSX.Element {
  return (
    <Box height={useWindowDimensions().height}>
      {CORNERS.map(({ name, label, at }) => (
        <Box key={name} position="absolute" {...at}>
          <Tooltip title={LONG} dataTestId={name}>
            <Box p={1}>
              <Text>{label}</Text>
            </Box>
          </Tooltip>
        </Box>
      ))}
    </Box>
  );
}

/** Long text wraps and the bubble stays inside the window from every corner. */
export const NearEachEdge: Story = {
  render: () => <Corners />,
  play: async ({ canvasElement }) => {
    for (const { name } of CORNERS) {
      const bubble = await open(name, canvasElement);
      await waitFor(() => {
        const box = bubble.getBoundingClientRect();
        expect(box.width).toBeGreaterThan(0);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(window.innerWidth);
        expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
      });
    }
  },
};
