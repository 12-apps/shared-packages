import { BreakAfter } from '@12-apps/ui/typography/BreakAfter';
import { InlineText } from '@12-apps/ui/typography/InlineText';
import { KeepTogether } from '@12-apps/ui/typography/KeepTogether';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

/** `Text` in each of its looks, and the pieces that go inside one. */
export function TextSection(): React.JSX.Element {
  return (
    <Section title="Text" testID="section-text">
      <Text testID="text-body">Corpo do texto, tamanho md.</Text>
      <Text testID="text-break-after">
        <BreakAfter text="webhook.charge.refunded" after="." />
      </Text>
      <Text color="danger" size="lg" testID="text-around">
        Fora <InlineText weight="semibold" testID="text-inline">dentro</InlineText>
      </Text>
      <Text testID="text-keep-together">
        Entregue por Ana Beatriz de <KeepTogether>Albuquerque-Montenegro · ENTREGADORA RESPONSÁVEL</KeepTogether>
      </Text>
      {SIZES.map((size) => (
        <Text key={size} size={size} testID={`text-size-${size}`}>
          Tamanho {size}
        </Text>
      ))}
      <Text variant="heading" testID="text-heading">
        Um título
      </Text>
      <Text variant="caption" testID="text-caption">
        Uma legenda
      </Text>
      <Text variant="code" testID="text-code">
        const x = 1;
      </Text>
      {COLORS.map((color) => (
        <Text key={color} color={color} testID={`text-color-${color}`}>
          Cor {color}
        </Text>
      ))}
      <Text italic underline strikethrough testID="text-decorated">
        Itálico, sublinhado e riscado
      </Text>
    </Section>
  );
}
