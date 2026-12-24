import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import * as React from 'react';
import { View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { TutorialOverlay } from './TutorialOverlay.native';
import type { TutorialOverlayProps, TutorialStep } from './TutorialOverlay.types.native';
import { TutorialTarget } from './TutorialTarget.native';
import { PT_BR_TUTORIAL_COPY } from '../../../pt-BR.feedback';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

const meta: Meta<typeof TutorialOverlay> = {
  title: 'Overlays/TutorialOverlay (native)',
  component: TutorialOverlay,
  parameters: { layout: 'fullscreen' },
  tags: ['component:TutorialOverlay'],
};

export default meta;
type Story = StoryObj<typeof TutorialOverlay>;

const STEPS: TutorialStep[] = [
  {
    id: 'mesas',
    target: 'mesas',
    title: 'Suas mesas',
    content: 'Toque numa mesa para abrir a conta dela, ou leia a Comanda 25 do cliente.',
    position: 'bottom',
  },
  { id: 'caixa', target: 'caixa', title: 'O caixa', content: 'Abra e feche o dia por aqui.' },
  { id: 'vender', target: 'vender', title: 'Vender', content: 'Comece uma venda de balcão.', position: 'top' },
];

const LONG: TutorialStep[] = [
  {
    id: 'longo',
    target: 'caixa',
    title: 'Fechamento do caixa com conferência das formas de pagamento',
    content:
      'Antes de fechar o dia, confira o dinheiro da gaveta, os recebimentos no Pix e no cartão de crédito e débito, e as sangrias e suprimentos lançados durante o expediente. Qualquer diferença fica registrada no relatório do fechamento.',
    action: { label: 'Conferir agora', onClick: () => undefined },
  },
  ...STEPS.slice(1),
];

/** A small app: three places a tour can point at, inside the host the overlay is drawn in. */
function App(props: Partial<TutorialOverlayProps>) {
  const theme = useUiTheme();
  const tile = {
    backgroundColor: theme.palette.background.paper,
    borderColor: theme.palette.divider,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    padding: theme.spacing(2),
  };
  return (
    <View style={{ flex: 1, minHeight: 640, backgroundColor: theme.palette.background.default }}>
      <PortalHost>
        <View style={{ padding: theme.spacing(2), gap: theme.spacing(2), flex: 1 }}>
          <TutorialTarget target="mesas">
            <View style={tile}>
              <Text>Mesa 4 · Mesa 7 · Mesa 12</Text>
            </View>
          </TutorialTarget>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
            <TutorialTarget target="caixa">
              <View style={tile}>
                <Text>Caixa</Text>
              </View>
            </TutorialTarget>
          </View>
          <View style={{ flex: 1 }} />
          <TutorialTarget target="vender">
            <Button onPress={() => undefined}>Nova venda</Button>
          </TutorialTarget>
        </View>
        <TutorialOverlay copy={PT_BR_TUTORIAL_COPY} steps={STEPS} onComplete={fn()} onSkip={fn()} {...props} />
      </PortalHost>
    </View>
  );
}

const shown = async (canvasElement: HTMLElement, step = 0): Promise<HTMLElement> => {
  const card = await within(canvasElement.ownerDocument.body).findByTestId(`tutorial-step-${step}`);
  await waitFor(() => expect(card.getAttribute('aria-hidden')).toBeNull());
  // Then it fades in, over the 300ms the web's `Fade` takes.
  await waitFor(() => expect(card).toBeVisible());
  return card;
};

export const Tooltip: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const card = await shown(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await expect(within(card).getByText('Suas mesas')).toBeVisible();
    await expect(page.queryByTestId('tutorial-highlight')).toBeNull();
    await userEvent.click(page.getByTestId('tutorial-next-button'));
    await expect(within(await shown(canvasElement, 1)).getByText('O caixa')).toBeVisible();
  },
};

export const Spotlight: Story = {
  render: () => <App variant="spotlight" allowSkip />,
  play: async ({ canvasElement }) => {
    await shown(canvasElement);
    await expect(within(canvasElement.ownerDocument.body).getByTestId('tutorial-highlight')).toBeVisible();
  },
};

export const Highlight: Story = { render: () => <App variant="highlight" initialStep={1} /> };

export const Modal: Story = { render: () => <App variant="modal" /> };

export const LastStep: Story = {
  render: () => <App initialStep={2} allowSkip />,
  play: async ({ canvasElement }) => {
    await shown(canvasElement, 2);
    await expect(within(canvasElement.ownerDocument.body).getByTestId('tutorial-finish-button')).toBeVisible();
  },
};

export const RequiresAction: Story = {
  render: () => <App steps={[{ ...STEPS[0]!, requiresAction: true }, ...STEPS.slice(1)]} />,
  play: async ({ canvasElement }) => {
    await shown(canvasElement);
    const next = within(canvasElement.ownerDocument.body).getByTestId('tutorial-next-button');
    await expect(next.getAttribute('aria-disabled')).toBe('true');
  },
};

/** Long pt-BR words wrap inside the card at 320, and the navigation wraps under them. */
export const LongText: Story = {
  render: () => <App steps={LONG} allowSkip />,
  play: async ({ canvasElement }) => {
    const card = await shown(canvasElement);
    await waitFor(() => expect(card.getBoundingClientRect().right).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth));
  },
};

/** A key no `TutorialTarget` holds: the card stays hidden, as the web's does for a selector that finds nothing. */
export const MissingTarget: Story = {
  render: () => <App steps={[{ id: 'nada', target: 'ninguem', title: 'Sem alvo', content: 'Nada a mostrar.' }]} />,
  play: async ({ canvasElement }) => {
    const card = await within(canvasElement.ownerDocument.body).findByTestId('tutorial-step-0');
    await expect(card.getAttribute('aria-hidden')).toBe('true');
  },
};

/** Escape skips the tour, over steps that name real `TutorialTarget` keys: the app hears the skip and closes it. */
export const EscapeSkips: Story = {
  render: function EscapeSkipsStory() {
    const [active, setActive] = React.useState(true);
    return <App active={active} onSkip={() => setActive(false)} />;
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await shown(canvasElement);
    await expect(await page.findByRole('dialog', { name: 'Suas mesas' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(page.queryByRole('dialog', { name: 'Suas mesas' })).toBeNull());
  },
};
