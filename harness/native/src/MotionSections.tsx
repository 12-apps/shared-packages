import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { AnimatedIcon } from '@12-apps/ui/utility/AnimatedIcon';
import { Transition } from '@12-apps/ui/utility/Transition';
import * as React from 'react';

import { Section } from './Section';

/** A long pt-BR line: it must wrap inside the transition at 320, never push the page wider. */
const LONG_NOTICE =
  'O pedido da comanda 42 foi enviado para a cozinha e será preparado assim que a estação de bebidas terminar os pedidos anteriores da fila.';

/** Two transitions driven by one button: a fade, and a collapse around a long line. */
export function TransitionSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <Section title="Transition" testID="section-transition">
      <Button size="sm" onClick={() => setOpen((was) => !was)} testID="transition-toggle">
        {open ? 'Esconder aviso' : 'Mostrar aviso'}
      </Button>
      <Transition in={open} variant="fade" duration={150} testID="transition-fade">
        <Text>Pedido enviado</Text>
      </Transition>
      <Transition in={open} variant="collapse" duration={150} testID="transition-collapse">
        <Text>{LONG_NOTICE}</Text>
      </Transition>
    </Section>
  );
}

/** Each surface with a house glyph on it, two sizes, and one icon that takes focus and a press. */
export function AnimatedIconSection(): React.JSX.Element {
  const [presses, setPresses] = React.useState(0);
  return (
    <Section title="AnimatedIcon" testID="section-animated-icon">
      <Stack direction="row" gap={2} wrap>
        <AnimatedIcon variant="pulse" glow dataTestId="motion-icon-glow">
          <Icon name="ArrowUpward" />
        </AnimatedIcon>
        <AnimatedIcon variant="float" metallic dataTestId="motion-icon-metallic">
          <Icon name="ArrowUpward" />
        </AnimatedIcon>
        <AnimatedIcon variant="rotate" gradient dataTestId="motion-icon-gradient">
          <Icon name="ArrowUpward" />
        </AnimatedIcon>
        <AnimatedIcon variant="breathe" glass ripple dataTestId="motion-icon-glass">
          <Icon name="ArrowUpward" />
        </AnimatedIcon>
        <AnimatedIcon size="xs" dataTestId="motion-icon-xs">
          <Icon name="ArrowUpward" />
        </AnimatedIcon>
        <AnimatedIcon size="xl" shadow="elevated" dataTestId="motion-icon-xl">
          <Icon name="ArrowUpward" />
        </AnimatedIcon>
        <AnimatedIcon
          variant="bounce"
          tabIndex={0}
          aria-label="Atualizar pedidos"
          onClick={() => setPresses((count) => count + 1)}
          dataTestId="motion-icon-press"
        >
          <Icon name="ArrowUpward" />
        </AnimatedIcon>
      </Stack>
      <Text testID="motion-icon-presses">{`Toques: ${presses}`}</Text>
    </Section>
  );
}

/** Both motion pieces, mounted as one line of the gallery. */
export function MotionSections(): React.JSX.Element {
  return (
    <>
      <AnimatedIconSection />
      <TransitionSection />
    </>
  );
}
