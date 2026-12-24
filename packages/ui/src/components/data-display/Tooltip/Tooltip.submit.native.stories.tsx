import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Tooltip } from './Tooltip.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { FormMessage } from '../../form/Form/index.native';
import { FormContainer, SubmitButton, useFormHold } from '../../form/total-form/index.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/** The native tooltip round a form's submit button: on, off, while the form is sent and while it waits. */
const meta: Meta<typeof Tooltip> = {
  title: 'Overlays/Tooltip/Native submit',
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

const NO_VALUES = {};

function Waiting(): null {
  useFormHold('photo', true);
  return null;
}

function Forms(): React.JSX.Element {
  const theme = useUiTheme();
  const [sent, setSent] = React.useState(0);
  const [plainSent, setPlainSent] = React.useState(0);
  const [neverDone] = React.useState(() => () => new Promise<void>(() => undefined));
  return (
    <View style={{ padding: 16, minHeight: 480, backgroundColor: theme.palette.background.default }}>
      <Stack gap={3}>
        <FormContainer initialValues={NO_VALUES} onSubmit={() => setSent((n) => n + 1)}>
          <Tooltip title="Salva o prato no cardápio" dataTestId="on">
            <SubmitButton describedBy="on-note" dataTestId="on-submit">Salvar prato</SubmitButton>
          </Tooltip>
          <FormMessage id="on-note">O preço vale a partir de hoje</FormMessage>
          <Text dataTestId="sent">{`Envios: ${sent}`}</Text>
        </FormContainer>
        <FormContainer initialValues={NO_VALUES} onSubmit={() => setPlainSent((n) => n + 1)}>
          <Tooltip title="Publica o cardápio na loja" dataTestId="plain">
            <Button type="submit">Publicar cardápio</Button>
          </Tooltip>
          <Text dataTestId="plain-sent">{`Publicações: ${plainSent}`}</Text>
        </FormContainer>
        <FormContainer initialValues={NO_VALUES} onSubmit={() => undefined}>
          <Tooltip title="Preencha o nome do prato" dataTestId="disabled">
            <SubmitButton disabled dataTestId="disabled-submit">Salvar sem nome</SubmitButton>
          </Tooltip>
        </FormContainer>
        <FormContainer initialValues={NO_VALUES} onSubmit={() => undefined}>
          <Waiting />
          <Tooltip title="A foto ainda está sendo enviada" dataTestId="held">
            <SubmitButton dataTestId="held-submit">Salvar com foto</SubmitButton>
          </Tooltip>
        </FormContainer>
        <FormContainer initialValues={NO_VALUES} onSubmit={neverDone}>
          <Tooltip title="O prato está sendo salvo" dataTestId="sending">
            <SubmitButton dataTestId="sending-submit">Salvar e esperar</SubmitButton>
          </Tooltip>
        </FormContainer>
      </Stack>
    </View>
  );
}

/** Every state the button has, each under its own hint. */
export const SubmitButtons: Story = { render: () => <Forms /> };

/** A hold opens the hint and sends nothing, on release too. */
export const HoldSendsNothing: Story = {
  render: () => <Forms />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.pointer({ keys: '[MouseLeft>]', target: canvas.getByText('Salvar prato') });
    const bubble = await within(document.body).findByTestId('on-content');
    await userEvent.pointer({ keys: '[/MouseLeft]' });
    await waitFor(() => expect(bubble).toBeVisible());
    await expect(canvas.getByTestId('sent')).toHaveTextContent('Envios: 0');
  },
};
