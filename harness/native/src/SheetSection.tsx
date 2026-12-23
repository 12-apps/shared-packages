import { Sheet } from '@12-apps/ui/data-display/Sheet';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

type Shape = 'note' | 'list' | 'side';

const OPENERS: Record<Shape, string> = {
  note: 'Abrir aviso',
  list: 'Abrir itens',
  side: 'Abrir cliente',
};

/** A sheet of one line, one longer than its ceiling, and a form on the right edge. */
export function SheetSection(): React.JSX.Element {
  const [shape, setShape] = React.useState<Shape | null>(null);
  const change = (open: boolean): void => {
    if (!open) setShape(null);
  };
  const footer = <Button onClick={() => setShape(null)}>Pronto</Button>;
  return (
    <Section title="Sheet" testID="section-sheet">
      {(Object.keys(OPENERS) as Shape[]).map((name) => (
        <Button key={name} onClick={() => setShape(name)} testID={`sheet-open-${name}`}>
          {OPENERS[name]}
        </Button>
      ))}
      <Sheet open={shape === 'note'} onOpenChange={change} title="Aviso" closeLabel="Fechar aviso" dataTestId="note">
        <Text>Vai com o pedido.</Text>
      </Sheet>
      <Sheet
        open={shape === 'list'}
        onOpenChange={change}
        title="Itens"
        description="Escolha o que vai para a cozinha."
        closeLabel="Fechar itens"
        footer={footer}
        dataTestId="list"
      >
        {Array.from({ length: 40 }, (_, index) => (
          <Text key={index}>{`Item ${index + 1}`}</Text>
        ))}
      </Sheet>
      <Sheet
        open={shape === 'side'}
        onOpenChange={change}
        position="right"
        title="Cliente"
        closeLabel="Fechar cliente"
        footer={footer}
        dataTestId="side"
      >
        <Input label="Nome" fullWidth />
      </Sheet>
    </Section>
  );
}
