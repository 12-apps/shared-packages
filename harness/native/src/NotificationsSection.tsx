import type { NotificationMessages } from '@12-apps/notifications';
import {
  createWebNotifications,
  type DevicePushPermission,
  type NotificationsTransport,
} from '@12-apps/notifications/react';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const MESSAGES: NotificationMessages = {
  unauthenticated: 'Entre para ver seus avisos.',
  invalidBody: 'Não foi possível ler o pedido.',
  operationFailed: 'Não deu certo. Tente de novo.',
  markReadTargetRequired: 'Informe um aviso.',
  panelTitle: 'Avisos',
  markAllRead: 'Marcar tudo como lido',
  loading: 'Buscando avisos...',
  loadMore: 'Ver mais',
  loadingMore: 'Buscando...',
  loadFailedTitle: 'Não foi possível buscar seus avisos',
  loadFailedBody: 'Tente de novo em instantes.',
  retry: 'Tentar de novo',
  emptyTitle: 'Nenhum aviso',
  emptyBody: 'Quando houver novidade, ela aparece aqui.',
  openBell: 'Abrir avisos',
  openBellWithUnread: (count) => `Abrir avisos (${count} não lidos)`,
  unreadSuffix: 'não lido',
  deleteOne: (title) => `Excluir aviso: ${title}`,
  justNow: 'agora',
  minutesAgo: (minutes) => `há ${minutes} min`,
  hoursAgo: (hours) => `há ${hours} h`,
  daysAgo: (days) => `há ${days} dias`,
  dateLocale: 'pt-BR',
  preferencesTitle: 'Como avisamos você',
  preferencesLead: 'Escolha por onde quer receber cada assunto.',
  channelLabels: { EMAIL: 'E-mail', SMS: 'SMS', WHATSAPP: 'WhatsApp', WEB_PUSH: 'Neste aparelho' },
  channelUnavailableHints: {
    EMAIL: 'Envio de e-mail não configurado.',
    SMS: 'Cadastre um telefone para receber SMS.',
    WHATSAPP: 'Cadastre um telefone para receber WhatsApp.',
    WEB_PUSH: 'Alertas não configurados.',
  },
  categoryLabels: { consultas: { title: 'Consultas', description: 'Lembretes e remarcações.' } },
  categoryFallbackTitle: (category) => category,
  devicePushTitle: 'Alertas neste aparelho',
  devicePushIdle: 'Permita os alertas para receber avisos com o aplicativo fechado.',
  devicePushOn: 'Este aparelho está recebendo avisos.',
  devicePushDenied: 'Permissão negada. Mude nas configurações do aparelho.',
  devicePushFailed: 'Não foi possível ativar. Tente de novo.',
  devicePushEnable: 'Ativar',
  devicePushEnabling: 'Ativando...',
};

const row = (id: string, title: string, readAt: string | null) => ({
  id,
  type: 'exam.ready',
  category: 'consultas',
  title,
  body: 'O laudo está na ficha, com a receita e a data do retorno.',
  link: `/exames/${id}`,
  data: {},
  readAt,
  createdAt: '2026-08-13T09:00:00.000Z',
});

const PAGES: Record<string, unknown> = {
  '/api/account/notifications/unread-count': { count: 1 },
  '/api/account/notifications?limit=20': {
    items: [row('n1', 'Resultado do exame pronto para retirada', null), row('n2', 'Consulta remarcada', '2026-08-13T10:00:00.000Z')],
    nextCursor: null,
  },
  '/api/account/notification-preferences': {
    preferences: { consultas: { EMAIL: true, SMS: false, WHATSAPP: false, WEB_PUSH: true } },
    availability: { EMAIL: true, SMS: false, WHATSAPP: false, WEB_PUSH: true },
    categories: ['consultas'],
  },
};

/** This app has no API: the reads come from the table above, and a write answers yes. */
const transport: NotificationsTransport = {
  get: <T,>(path: string) =>
    path in PAGES ? Promise.resolve(PAGES[path] as T) : Promise.reject(new Error(`no answer for ${path}`)),
  send: <T,>() => Promise.resolve({ ok: true as const, data: {} as T }),
};

/** A device that lets the reader decide: it says yes when asked. */
const devicePermission = ({ ask }: { ask: boolean }): Promise<DevicePushPermission> =>
  Promise.resolve(ask ? 'granted' : 'undetermined');

const VISIT = {
  id: 'visit-42',
  kind: 'visit',
  title: 'Consulta em andamento',
  body: 'A Nina já está com a veterinária.',
  link: '/consultas/42',
  steps: [
    { id: 'placed', label: 'Recebido' },
    { id: 'preparing', label: 'Em preparo' },
    { id: 'ready', label: 'Pronto' },
    { id: 'done', label: 'Entregue' },
  ],
  activeStepId: 'preparing',
  updatedAt: '2026-08-13T09:05:00.000Z',
};
const LIVE = [VISIT];

const notifications = createWebNotifications({
  apiBase: '/api/account',
  messages: MESSAGES,
  transport,
  webPush: { devicePermission },
  liveActivities: {
    messages: {
      sectionTitle: 'Acontecendo agora',
      openActivity: (title) => `Abrir: ${title}`,
      updated: (relative) => `Atualizado ${relative}`,
    },
    useActivities: () => LIVE,
  },
  renderActions: ({ id }) =>
    id === 'n1' ? (
      <Button size="sm" minTapHeight={40} testID="notifications-confirm">
        Confirmar
      </Button>
    ) : null,
});
const { BellWithPanel, page: PreferencesPage } = notifications;

/**
 * The bell, its panel with a live card, and the preferences screen of
 * `@12-apps/notifications/react`, mounted as an app mounts them.
 */
export function NotificationsSection(): React.JSX.Element {
  const [opened, setOpened] = React.useState('');
  return (
    <Section title="Notifications" testID="section-notifications">
      <Stack direction="row" gap={1} align="center">
        <BellWithPanel onNavigate={setOpened} />
        <Text testID="notifications-opened">{`Aberto: ${opened}`}</Text>
      </Stack>
      <Box>
        <PreferencesPage />
      </Box>
    </Section>
  );
}
