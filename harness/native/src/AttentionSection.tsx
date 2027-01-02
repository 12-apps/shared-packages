import { attentionKind, defineAttention, type AttentionItem } from '@12-apps/notifications/attention';
import {
  AttentionHost,
  attentionView,
  createAttentionPreferences,
  defineAttentionViews,
  type AttentionCollapsedMessages,
  type AttentionMessages,
} from '@12-apps/notifications/attention/react';
import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

const MINUTE = 60_000;
const NOW = Date.parse('2026-08-13T12:00:00.000Z');

interface RoomItem extends AttentionItem {
  readonly room: string;
}

const levels = { off: 'Nunca', late: 'Só urgentes', all: 'Tudo' };
const MESSAGES: AttentionMessages = {
  waited: (minutes) => `${minutes} min`,
  button: ({ title, what, waited, others }) => `Próximo: ${title}, ${what}, ${waited}${others > 0 ? `, mais ${others}` : ''}`,
  others: (count) => `Ver mais ${count}`,
  severity: { calm: 'no prazo', late: 'atrasado', spent: 'muito atrasado' },
  othersTitle: 'Também esperando',
  preferences: {
    quickLabel: 'Ajustes dos alertas',
    sound: { title: 'Som', shortTitle: 'Som', description: 'Toca quando algo novo espera.', levels, hints: levels, test: 'Testar o som' },
    vibration: {
      title: 'Vibração',
      shortTitle: 'Vibração',
      description: 'Vibra quando algo novo espera.',
      levels,
      hints: levels,
      test: 'Testar a vibração',
      unavailable: 'Este aparelho não vibra.',
      unavailableShort: 'Não vibra.',
    },
    push: {
      title: 'Avisos',
      shortTitle: 'Avisos',
      description: 'Chegam com a tela bloqueada.',
      levels,
      hints: levels,
      enable: 'Permitir avisos',
      test: 'Enviar um teste',
      unavailable: 'Indisponível neste aparelho.',
    },
    position: { title: 'Posição', moved: 'Você moveu o botão.', resting: 'No canto.', reset: 'Voltar ao canto' },
  },
};

const FOLDED: AttentionCollapsedMessages = {
  tab: (count) => `Abrir ${count} alertas`,
  collapse: 'Recolher o botão',
  empty: 'Nada esperando',
};

const registry = defineAttention({
  categories: ['ward'],
  kinds: [attentionKind<RoomItem>({ id: 'bell', category: 'ward', budgetMs: 5 * MINUTE })],
});

const waiting = (room: string, minutes: number): RoomItem => ({ id: room, kind: 'bell', since: NOW - minutes * MINUTE, room });
const ITEMS = [waiting('12', 12), waiting('7', 6), waiting('3', 1)];

/**
 * FUT-9324's attention button through the PUBLISHED native build: one thing far
 * past its time and two more waiting, over a page whose own button it must leave
 * in reach. Drawn in the app's root view, as a device's screen holds it.
 */
export function AttentionSection({ folds }: { folds: boolean }): React.JSX.Element {
  const [opened, setOpened] = React.useState('nenhum');
  const views = React.useMemo(
    () =>
      defineAttentionViews(registry, {
        bell: attentionView<RoomItem>({
          icon: <GlyphIcon glyph={{ name: 'Bell', box: 24, paths: ['M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5a6 6 0 0 0-12 0v5l-2 2v1h16v-1z'] }} />,
          describe: ({ room }) => ({ title: `Sala ${room}`, what: 'Tocou a campainha' }),
          onOpen: ({ room }) => setOpened(room),
        }),
      }),
    [],
  );
  const [preferences] = React.useState(() => createAttentionPreferences({ storageKey: 'harness-attention' }));
  return (
    <Box flex={1} bg="default" p={2} gap={1} testID="section-attention">
      <Text testID="attention-opened">{`Aberto: ${opened}`}</Text>
      <AttentionHost
        registry={registry}
        views={views}
        items={ITEMS}
        now={NOW}
        messages={MESSAGES}
        preferences={preferences}
        bottom={16}
        collapsed={folds ? FOLDED : undefined}
      />
    </Box>
  );
}
