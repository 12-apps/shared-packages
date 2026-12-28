import { Button } from '@12-apps/ui/form/Button';
import { HeaderButton } from '@12-apps/ui/form/HeaderButton';
import { Box } from '@12-apps/ui/layout/Box';
import { Collapsible, CollapsibleContent } from '@12-apps/ui/layout/Collapsible';
import { Separator } from '@12-apps/ui/layout/Separator';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { ScrollView } from 'react-native';

import { Section } from './Section';

/**
 * FUT-7236..7238's small pieces through the PUBLISHED native build.
 * `small-pieces.spec.ts` measures them at 320 and 390, light and dark.
 */
const LABELLED_ABOVE_A_LIST = [
  { id: 'sep-list-xs', size: 'xs', label: 'Sua conta' },
  { id: 'sep-list-md', size: 'md', label: 'Sua conta' },
  { id: 'sep-list-wrapped', size: 'md', label: 'Itens que ainda não foram enviados para a cozinha nem para o bar' },
] as const;

export function SeparatorSection(): React.JSX.Element {
  return (
    <Section title="Separator" testID="section-separator">
      <Separator data-testid="sep-solid" />
      <Separator variant="dashed" data-testid="sep-dashed" />
      <Separator variant="dotted" color="primary.main" data-testid="sep-dotted" />
      <Separator size="xs" margin={12} data-testid="sep-hairline" />
      <Separator length="50%" data-testid="sep-half" />
      <Separator data-testid="sep-labelled">Sua conta</Separator>
      <Stack direction="row" align="center" testID="sep-row">
        <Text>Antes</Text>
        <Separator orientation="vertical" length="40px" data-testid="sep-vertical" />
        <Text>Depois</Text>
      </Stack>
      <Box direction="row" align="center" height={120} testID="sep-tall-row">
        <Text>Antes</Text>
        <Separator orientation="vertical" data-testid="sep-vertical-labelled">
          ou
        </Separator>
        <Text>Depois</Text>
      </Box>
      {/* A row sized by its content alone, where a relative length is a fraction of it. */}
      <Stack direction="row" testID="sep-unsized-row">
        <Box height={120} justify="center">
          <Text>Antes</Text>
        </Box>
        <Separator orientation="vertical" length="25%" data-testid="sep-vertical-relative">
          ou
        </Separator>
      </Stack>
      {/* Tight boxes: the rule gives way and what follows it stays in. */}
      <Stack direction="row" testID="sep-tight-row">
        <Text>Antes</Text>
        <Separator />
        <Text>Depois</Text>
      </Stack>
      <Stack direction="row" testID="sep-tight-labelled-row">
        <Text>Antes</Text>
        <Separator>ou</Separator>
        <Text>Depois</Text>
      </Stack>
      <Box height={120} testID="sep-tight-column">
        <Text>Antes</Text>
        <Separator orientation="vertical" />
        <Text>Depois</Text>
      </Box>
      {/* A list below takes the column's shrink: the labelled group keeps its label's height. */}
      {LABELLED_ABOVE_A_LIST.map(({ id, size, label }) => (
        <Box key={id} height={400} testID={id}>
          <Text>Antes</Text>
          <Separator size={size} data-testid={`${id}-rule`}>
            {label}
          </Separator>
          <ScrollView>
            {Array.from({ length: 60 }, (_, row) => (
              <Text key={row}>{`Item ${row + 1}`}</Text>
            ))}
          </ScrollView>
        </Box>
      ))}
    </Section>
  );
}

export function CollapsibleSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [count, setCount] = React.useState(0);
  return (
    <Section title="Collapsible" testID="section-collapsible">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen((was) => !was)} testID="col-toggle">
        Ver a conta
      </Button>
      <Collapsible open={open} keepMounted testID="col-region">
        <CollapsibleContent testID="col-content">
          <Button variant="text" onClick={() => setCount((n) => n + 1)} testID="col-inside">
            {`Somar ${count}`}
          </Button>
        </CollapsibleContent>
      </Collapsible>
      <Text testID="col-after">Depois do painel</Text>
    </Section>
  );
}

/** A glyph in the button's own ink: React Native's buttons do not colour an icon. */
const Glyph = <Text>←</Text>;

export function HeaderButtonSection(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return (
    <Section title="HeaderButton" testID="section-header-button">
      <HeaderButton
        text="Voltar"
        icon={Glyph}
        variant="text"
        color="inherit"
        onClick={() => setCount((n) => n + 1)}
        dataTestId="hb-back"
      />
      <Text testID="hb-count">{`Voltou ${count}`}</Text>
      <HeaderButton text="Voltar para o mapa de mesas do salão principal" icon={Glyph} variant="outlined" dataTestId="hb-long" />
      <HeaderButton text="Imprimir" icon={Glyph} variant="text" color="inherit" disabled dataTestId="hb-disabled" />
    </Section>
  );
}
