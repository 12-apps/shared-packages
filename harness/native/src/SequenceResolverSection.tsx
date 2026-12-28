import { SequenceResolver, type SequenceItem, type SequenceResolverLabels } from '@12-apps/ui/feedback/SequenceResolver';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

interface Problem extends SequenceItem {
  name: string;
}

const LATE = 'Atrasado';
const AWAY = 'Avisou que não vai';
const ALL: Problem[] = [
  { key: 'ana', kindLabel: LATE, name: 'Ana Beatriz Figueiredo de Albuquerque' },
  { key: 'bruno', kindLabel: AWAY, name: 'Bruno' },
  { key: 'carla', kindLabel: LATE, name: 'Carla' },
];

const LABELS: SequenceResolverLabels = {
  back: 'Voltar',
  backAccessible: 'Voltar ao problema anterior',
  close: 'Fechar',
  skip: 'Depois',
  step: (position, total, item) => `Problema ${position} de ${total} · ${item.kindLabel}`,
  introStep: 'Problemas',
  doneStep: 'Pronto',
  progress: 'Progresso',
  failed: 'Não deu certo',
};

const keysOf = (kind: string): string[] => ALL.filter((item) => item.kindLabel === kind).map((item) => item.key);

/**
 * The native `SequenceResolver`: an intro with two kinds, three steps with a
 * long name, "Ver todos (3)" and the end screen. A spec walks it at a phone's
 * width (the bottom sheet) and a desktop's (the centred dialog).
 */
export function SequenceResolverSection(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [queue, setQueue] = React.useState<Problem[] | null>(null);
  const [closed, setClosed] = React.useState('');
  const start = (kind?: string): void => setQueue(kind ? ALL.filter((item) => item.kindLabel === kind) : ALL);
  return (
    <Section title="SequenceResolver" testID="section-sequence-resolver">
      <Button
        onClick={() => {
          setQueue(null);
          setOpen(true);
        }}
        testID="sequence-open"
      >
        Resolver problemas
      </Button>
      <Text testID="sequence-closed">{closed}</Text>
      <SequenceResolver<Problem, string>
        open={open}
        onClose={(summary) => {
          setOpen(false);
          setClosed(`Resolvidos: ${summary.resolved} de ${summary.total}`);
        }}
        intro={
          queue
            ? undefined
            : {
                title: '3 problemas a resolver',
                description: 'Resolva um tipo de cada vez, ou todos em sequência.',
                categories: [
                  { label: LATE, description: 'Chegaram depois do horário', count: 2, onPick: () => start(LATE) },
                  { label: AWAY, count: 1, onPick: () => start(AWAY) },
                ],
                startAllLabel: 'Resolver todos em sequência',
                onStartAll: () => start(),
              }
        }
        queue={queue ?? []}
        renderStep={(item, api) => ({
          content: (
            <>
              <Text {...api.titleProps} variant="heading" size="md">
                {item.name}
              </Text>
              <Text>O que aconteceu com esta pessoa hoje?</Text>
            </>
          ),
          primary: { label: 'Salvar', onClick: () => api.resolve(`salvo ${item.key}`) },
        })}
        overview={{
          label: (total) => `Ver todos (${total})`,
          title: '3 problemas a resolver',
          categories: [
            { label: `${LATE} · 2`, description: 'Ana Beatriz, Carla', keys: keysOf(LATE) },
            { label: `${AWAY} · 1`, description: 'Bruno', keys: keysOf(AWAY) },
          ],
          pickLabel: 'Resolver',
          continueLabel: 'Continuar em sequência',
        }}
        done={(summary) => ({
          title: `${summary.resolved} de ${summary.total} resolvidos`,
          description: 'Os que ficaram para depois seguem na lista.',
          confirmLabel: 'Concluir',
        })}
        labels={LABELS}
        dataTestId="sequence"
      />
    </Section>
  );
}
