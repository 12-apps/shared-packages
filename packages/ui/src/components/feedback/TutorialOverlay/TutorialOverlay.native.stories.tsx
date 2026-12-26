import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import * as React from 'react';
import { useWindowDimensions, View } from 'react-native';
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

/** A small app: three places a tour can point at, inside the host the overlay is drawn in. `fit` sizes it to the window, so a short one is short. */
function App({ fit, ...props }: Partial<TutorialOverlayProps> & { fit?: boolean }) {
  const theme = useUiTheme();
  const screenSize = useWindowDimensions();
  const tile = {
    backgroundColor: theme.palette.background.paper,
    borderColor: theme.palette.divider,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    padding: theme.spacing(2),
  };
  return (
    <View style={{ flex: 1, ...(fit ? { height: screenSize.height } : { minHeight: 640 }), backgroundColor: theme.palette.background.default }}>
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

/** A short screen (320x480) and a long step: the card stops short of the layer's edges, its body scrolls, and its buttons stay in reach. */
export const ShortScreen: Story = {
  render: () => <App fit steps={LONG} allowSkip />,
  play: async ({ canvasElement }) => {
    const card = await shown(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const height = canvasElement.ownerDocument.documentElement.clientHeight;
    await waitFor(() => expect(page.getByTestId('tutorial-next-button').getBoundingClientRect().bottom).toBeLessThanOrEqual(height));
    await expect(card.getBoundingClientRect().bottom).toBeLessThanOrEqual(height);
  },
};

/** A target at the edge of the screen: the card is kept inside it, and its arrow still points at the target, not at the card's centre. */
export const ArrowAtTheEdge: Story = {
  render: () => <App steps={[{ ...STEPS[1]!, position: 'bottom' }, ...STEPS.slice(2)]} />,
  play: async ({ canvasElement }) => {
    await shown(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const arrow = page.getByTestId('tutorial-arrow').getBoundingClientRect();
    const target = page.getByText('Caixa').getBoundingClientRect();
    await expect(Math.abs(arrow.left + arrow.width / 2 - (target.left + target.width / 2))).toBeLessThanOrEqual(1);
  },
};

/** A tour started from a button: Tab stays in the card while the tour blocks the page, and closing it gives the focus back to the button. */
export const FocusStaysInTheCard: Story = {
  render: function FocusStaysInTheCardStory() {
    const [active, setActive] = React.useState(false);
    return (
      <View style={{ flex: 1 }}>
        <Button onPress={() => setActive(true)} testID="tour-opener">
          Ver o tour
        </Button>
        <App active={active} allowSkip onSkip={() => setActive(false)} onComplete={() => setActive(false)} />
      </View>
    );
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const opener = page.getByTestId('tour-opener');
    await userEvent.click(opener);
    await shown(canvasElement);
    await userEvent.click(page.getByTestId('tutorial-next-button'));
    const next = await shown(canvasElement, 1);
    await waitFor(() => expect(next.contains(canvasElement.ownerDocument.activeElement)).toBe(true));
    for (let tab = 0; tab < 6; tab += 1) {
      await userEvent.tab();
      await expect(next.contains(canvasElement.ownerDocument.activeElement)).toBe(true);
    }
    await userEvent.tab({ shift: true });
    await expect(next.contains(canvasElement.ownerDocument.activeElement)).toBe(true);
    await userEvent.click(page.getByTestId('tutorial-skip-button'));
    await waitFor(() => expect(canvasElement.ownerDocument.activeElement).toBe(opener));
  },
};
