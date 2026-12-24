import { TutorialOverlay, TutorialTarget, type TutorialStep } from '@12-apps/ui/feedback/TutorialOverlay';
import { Button } from '@12-apps/ui/form/Button';
import { Card } from '@12-apps/ui/layout/Card';
import { Stack } from '@12-apps/ui/layout/Stack';
import { PT_BR_TUTORIAL_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const STEPS: TutorialStep[] = [
  {
    id: 'mesas',
    target: 'mesas',
    title: 'Suas mesas',
    content: 'Toque numa mesa para abrir a conta dela, ou leia a Comanda 25 do cliente.',
    position: 'bottom',
  },
  {
    id: 'caixa',
    target: 'caixa',
    title: 'Fechamento do caixa com conferência das formas de pagamento',
    content:
      'Antes de fechar o dia, confira o dinheiro da gaveta, os recebimentos no Pix e as sangrias e suprimentos lançados durante o expediente.',
  },
  { id: 'vender', target: 'vender', title: 'Vender', content: 'Comece uma venda de balcão.', position: 'top' },
];

/**
 * The native `TutorialOverlay` over three `TutorialTarget`s, at `?view=tutorial`
 * (the root is a `PortalHost` there): "Abrir tour" opens it, and the line under
 * the button says how it ended.
 */
export function TutorialOverlaySection(): React.JSX.Element {
  const [active, setActive] = React.useState(false);
  const [ended, setEnded] = React.useState('nenhum');
  const end = (how: string) => () => {
    setActive(false);
    setEnded(how);
  };
  return (
    <Section title="TutorialOverlay" testID="section-tutorial-overlay">
      <Stack gap={2}>
        <TutorialTarget target="mesas">
          <Card testID="tour-mesas">
            <Text>Mesa 4 · Mesa 7 · Mesa 12</Text>
          </Card>
        </TutorialTarget>
        <Stack direction="row" justify="end">
          <TutorialTarget target="caixa">
            <Card testID="tour-caixa">
              <Text>Caixa</Text>
            </Card>
          </TutorialTarget>
        </Stack>
        <TutorialTarget target="vender">
          <Button onPress={() => setActive(true)} testID="tour-open">
            Abrir tour
          </Button>
        </TutorialTarget>
        <Text testID="tour-ended">Tour: {ended}</Text>
      </Stack>
      <TutorialOverlay
        copy={PT_BR_TUTORIAL_COPY}
        steps={STEPS}
        active={active}
        variant="spotlight"
        showProgress
        allowSkip
        onComplete={end('concluído')}
        onSkip={end('pulado')}
      />
    </Section>
  );
}
