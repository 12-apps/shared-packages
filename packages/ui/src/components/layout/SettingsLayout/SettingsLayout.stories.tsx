import LanguageOutlined from '@mui/icons-material/LanguageOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import NotificationsOutlined from '@mui/icons-material/NotificationsOutlined';
import PaletteOutlined from '@mui/icons-material/PaletteOutlined';
import PaymentOutlined from '@mui/icons-material/PaymentOutlined';
import PersonOutlined from '@mui/icons-material/PersonOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import Box from '@mui/material/Box/index.js';
import Stack from '@mui/material/Stack/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { userEvent, within } from 'storybook/test';

import { SettingsLayout } from './SettingsLayout';
import type { SettingsNavGroup } from './SettingsLayout.types';

const GROUPS: SettingsNavGroup[] = [
  {
    id: 'account',
    label: 'Account',
    items: [
      { id: 'profile', label: 'Profile', icon: <PersonOutlined fontSize="small" /> },
      {
        id: 'security',
        label: 'Security',
        icon: <LockOutlined fontSize="small" />,
        keywords: ['password', 'two-factor', '2fa'],
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: <NotificationsOutlined fontSize="small" />,
      },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    description: 'Preferences that apply to this workspace only.',
    items: [
      { id: 'appearance', label: 'Appearance', icon: <PaletteOutlined fontSize="small" /> },
      {
        id: 'billing',
        label: 'Billing',
        icon: <PaymentOutlined fontSize="small" />,
        keywords: ['invoice', 'plan', 'payment'],
      },
    ],
  },
  {
    id: 'advanced',
    label: 'Advanced',
    items: [
      { id: 'language', label: 'Language & region', icon: <LanguageOutlined fontSize="small" /> },
    ],
  },
];

const ALL_ITEMS = GROUPS.flatMap((group) => group.items);

/** A minimal example panel that reflects the selected item. */
function ExamplePanel({ itemId }: { itemId: string }): React.JSX.Element {
  const item = ALL_ITEMS.find((candidate) => candidate.id === itemId) ?? ALL_ITEMS[0];
  return (
    <Stack spacing={1} sx={{ p: 1 }}>
      <Typography variant="h6">{item?.label}</Typography>
      <Typography variant="body2" color="text.secondary">
        This central panel renders a custom screen for “{item?.label}”. In a real app each item
        maps to its own route/component.
      </Typography>
      <Box
        sx={{
          mt: 1,
          height: 160,
          borderRadius: 1,
          border: (theme) => `1px dashed ${theme.palette.divider}`,
        }}
      />
    </Stack>
  );
}

const meta: Meta<typeof SettingsLayout> = {
  title: 'Layout/SettingsLayout',
  component: SettingsLayout,
  parameters: {
    layout: 'fullscreen',
  },
  tags: ['autodocs', 'component:SettingsLayout'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Controlled example: clicking a rail item swaps the central panel. */
export const Default: Story = {
  render: () => {
    const InteractiveSettings = (): React.JSX.Element => {
      const [active, setActive] = useState('profile');
      return (
        <Box sx={{ p: 3, minHeight: 480 }}>
          <SettingsLayout
            title="Settings"
            searchPlaceholder="Search settings"
            groups={GROUPS}
            activeItemId={active}
            onSelectItem={setActive}
          >
            <ExamplePanel itemId={active} />
          </SettingsLayout>
        </Box>
      );
    };
    return <InteractiveSettings />;
  },
};

/** Group headers can carry a one-line description (Facebook-style). */
export const WithDescriptions: Story = {
  render: () => (
    <Box sx={{ p: 3, minHeight: 480 }}>
      <SettingsLayout title="Settings" groups={GROUPS} activeItemId="billing">
        <ExamplePanel itemId="billing" />
      </SettingsLayout>
    </Box>
  ),
};

/** A single group renders as a flat list under the search field. */
export const FlatSingleGroup: Story = {
  render: () => (
    <Box sx={{ p: 3, minHeight: 480 }}>
      <SettingsLayout
        title="Settings"
        groups={[{ id: 'all', label: 'All settings', items: ALL_ITEMS }]}
        activeItemId="profile"
      >
        <ExamplePanel itemId="profile" />
      </SettingsLayout>
    </Box>
  ),
};

/** Items with `href` + a `linkComponent` render as navigation links. */
export const AsLinks: Story = {
  render: () => {
    const linkedGroups: SettingsNavGroup[] = GROUPS.map((group) => ({
      ...group,
      items: group.items.map((item) => ({ ...item, href: `#/settings/${item.id}` })),
    }));
    return (
      <Box sx={{ p: 3, minHeight: 480 }}>
        <SettingsLayout
          title="Settings"
          groups={linkedGroups}
          activeItemId="security"
          linkComponent="a"
        >
          <ExamplePanel itemId="security" />
        </SettingsLayout>
      </Box>
    );
  },
};

/** Items without icons still align cleanly. */
export const NoIcons: Story = {
  render: () => {
    const plainGroups: SettingsNavGroup[] = GROUPS.map((group) => ({
      ...group,
      items: group.items.map(({ icon: _icon, ...rest }) => rest),
    }));
    return (
      <Box sx={{ p: 3, minHeight: 480 }}>
        <SettingsLayout title="Settings" groups={plainGroups} activeItemId="appearance">
          <ExamplePanel itemId="appearance" />
        </SettingsLayout>
      </Box>
    );
  },
};

/**
 * A small area drawn as a card: no search field, no icons, a 200px bordered
 * rail beside the panel — the storefront's "Minha conta" prototype. Eight rows
 * read at a glance need no field to filter them.
 */
export const CardRailNoSearch: Story = {
  render: () => {
    const plainGroups: SettingsNavGroup[] = GROUPS.map((group) => ({
      ...group,
      items: group.items.map(({ icon: _icon, ...rest }) => rest),
    }));
    return (
      <Box sx={{ p: 3, minHeight: 480 }}>
        <SettingsLayout
          title="Settings"
          groups={plainGroups}
          activeItemId="appearance"
          searchable={false}
          railVariant="card"
        >
          <ExamplePanel itemId="appearance" />
        </SettingsLayout>
      </Box>
    );
  },
};

/**
 * Below `md` the rail stacks full-width above the panel.
 *
 * Storybook 9 moved viewport selection to `globals.viewport.value` — the
 * `parameters.viewport.defaultViewport` shape this story (and
 * `DrilldownIndex`/`DrilldownSection` below) used to set is not read by
 * `storybook@9.1.20` at all (the string appears nowhere in its `dist`), so it
 * silently did nothing and the canvas rendered at whatever width was already
 * selected — never the narrow phone width these stories are named for
 * (FUT-2778). Fixed the same way `AppHeader.stories.tsx`'s `Phone` story and
 * `Form.stories.tsx`'s `SixRowsOnTheSmallestPhone` already do: a `globals`
 * key on the story, naming a key from THIS project's own viewport scale
 * (`.storybook/preview.tsx`'s `options`: `xxs`/`xs`/`sm`/`md`/`lg`/`xlg`/`xxl`
 * — replacing Storybook's ~40-device stock list on purpose). `xxs` (320px) is
 * this component's own canonical narrow-width fixture:
 * `SettingsLayout.test.stories.tsx`'s drilldown-strip play functions already
 * pin their wrapper to 320px for the same "phone" scenario.
 */
export const Responsive: Story = {
  globals: { viewport: { value: 'xxs', isRotated: false } },
  render: () => (
    <Box sx={{ p: 2, minHeight: 480 }}>
      <SettingsLayout title="Settings" groups={GROUPS} activeItemId="profile">
        <ExamplePanel itemId="profile" />
      </SettingsLayout>
    </Box>
  ),
};

/**
 * `drilldown` at the area's index: on a phone the LIST is the page. The panel is
 * still mounted — only `display` moved — so the wide width shows it instead.
 */
export const DrilldownIndex: Story = {
  // globals.viewport.value: 'xxs' — parameters.viewport.defaultViewport is
  // dead in Storybook 9; see Responsive above (FUT-2778).
  globals: { viewport: { value: 'xxs', isRotated: false } },
  render: () => (
    <Box sx={{ p: 2, minHeight: 480 }}>
      <SettingsLayout
        title="Configuração"
        groups={GROUPS}
        navVariant="drilldown"
        railBreakpoint="lg"
        atIndex
        indexHref="#/config"
        backLabel="Voltar"
        linkComponent="a"
        searchPlaceholder="Pesquisar configurações"
      >
        <ExamplePanel itemId="profile" />
      </SettingsLayout>
    </Box>
  ),
};

/**
 * `drilldown` inside a section: the panel is the page, with a way back and a
 * scrollable strip of its siblings. The strip scrolls itself to the open
 * section, however the visitor arrived.
 */
export const DrilldownSection: Story = {
  // globals.viewport.value: 'xxs' — parameters.viewport.defaultViewport is
  // dead in Storybook 9; see Responsive above (FUT-2778).
  globals: { viewport: { value: 'xxs', isRotated: false } },
  render: () => (
    <Box sx={{ p: 2, minHeight: 480 }}>
      <SettingsLayout
        title="Configuração"
        groups={GROUPS}
        activeItemId="billing"
        navVariant="drilldown"
        railBreakpoint="lg"
        indexHref="#/config"
        backLabel="Voltar"
        linkComponent="a"
        sectionChips={GROUPS.flatMap((group) => group.items).map((item) => ({
          ...item,
          href: `#/config/${item.id}`,
          icon: undefined,
        }))}
      >
        <ExamplePanel itemId="billing" />
      </SettingsLayout>
    </Box>
  ),
};

/** The search that matches nothing offers the way out of itself. */
export const EmptySearchWithExit: Story = {
  render: () => (
    <Box sx={{ p: 3, minHeight: 420 }}>
      <SettingsLayout
        title="Configuração"
        groups={GROUPS}
        activeItemId="profile"
        // Opens ALREADY in the state it is named for. Without `defaultQuery` the
        // story renders the ordinary rail and the reader has to guess which term
        // matches nothing — a story named for a state nobody sees.
        defaultQuery="zzzz"
        emptySearchLabel="Nenhuma configuração encontrada."
        emptySearchAction={{ label: 'Limpar a busca' }}
      >
        <ExamplePanel itemId="profile" />
      </SettingsLayout>
    </Box>
  ),
};

/** The same rail, opened on a term that DOES match — the filtered middle state. */
export const SeededSearch: Story = {
  render: () => (
    <Box sx={{ p: 3, minHeight: 420 }}>
      <SettingsLayout
        title="Configuração"
        groups={GROUPS}
        activeItemId="billing"
        defaultQuery="bill"
        searchPlaceholder="Pesquisar configurações"
      >
        <ExamplePanel itemId="billing" />
      </SettingsLayout>
    </Box>
  ),
};

/** Every situation a host can resolve, on a rail and on the narrow-width chips. */
const MARKED_ITEMS: SettingsNavGroup['items'] = [
  { id: 'profile', label: 'Profile', status: 'ok', statusLabel: 'On' },
  { id: 'notifications', label: 'Notifications', status: 'off', statusLabel: 'Off' },
  { id: 'appearance', label: 'Appearance', status: 'new', statusLabel: 'Not opened yet' },
  {
    id: 'contact',
    label: 'Contact',
    status: 'attention',
    statusText: 'Pending',
    statusLabel: 'Pending: the phone number is missing',
  },
  {
    id: 'domains',
    label: 'Domains',
    status: 'down',
    statusText: 'Stopped',
    statusLabel: 'Stopped: the domain is not answering',
  },
  { id: 'billing', label: 'Billing', status: 'locked', statusLabel: 'In a higher plan' },
];

/**
 * `ok` and `off` are small dots, `new` a ring in the primary colour, `attention`
 * a larger amber dot with the host's word, `down` the same dot in red with its
 * own word, `locked` a padlock. Narrow the canvas below `md` to see the chips:
 * the attention chip has an amber wash, the down chip a red one, each with its
 * word after the label.
 */
export const SituationMarkers: Story = {
  render: () => (
    <Box sx={{ p: 3, minHeight: 420 }}>
      <SettingsLayout
        title="Settings"
        groups={[{ id: 'account', label: 'Account', items: MARKED_ITEMS }]}
        activeItemId="profile"
        navVariant="drilldown"
        atIndex={false}
        sectionChips={MARKED_ITEMS}
        sectionTitle="Profile"
      >
        <ExamplePanel itemId="profile" />
      </SettingsLayout>
    </Box>
  ),
};

/**
 * The row width, in css px, at which a host's rail first broke a one-word label
 * inside the word beside a long status word (FUT-9688).
 */
const NARROW_ROW_WIDTH = 222;

/** A row with no status, a two-word label beside a word, and a one-word label beside a longer one. */
const WORDED_ITEMS: SettingsNavGroup['items'] = [
  { id: 'profile', label: 'Perfil e marca', icon: <PersonOutlined fontSize="small" /> },
  {
    id: 'address',
    label: 'Endereço e contato',
    icon: <PlaceOutlined fontSize="small" />,
    status: 'attention',
    statusText: 'Pendente',
    statusLabel: 'Pendente: falta o telefone',
  },
  {
    id: 'domains',
    label: 'Domínios',
    icon: <LanguageOutlined fontSize="small" />,
    status: 'down',
    statusText: 'Fora do ar',
    statusLabel: 'Fora do ar: o domínio não responde',
  },
];

/**
 * The stacked rail in a 222px column: each row is exactly as wide as the host's
 * that broke. Stacked, the rail is folded behind its disclosure, so each story
 * opens it in its `play`.
 */
function narrowRail(activeItemId: string): React.JSX.Element {
  return (
    <Box sx={{ p: 3, minHeight: 320 }}>
      <Box sx={{ width: NARROW_ROW_WIDTH }}>
        <SettingsLayout
          title="Configuração"
          groups={[{ id: 'company', label: 'Empresa', items: WORDED_ITEMS }]}
          activeItemId={activeItemId}
          searchable={false}
          railBreakpoint={100000}
        >
          <Typography variant="body2" color="text.secondary">
            The section's own screen.
          </Typography>
        </SettingsLayout>
      </Box>
    </Box>
  );
}

const openFoldedRail: Story['play'] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByTestId('settings-toggle'));
};

/**
 * The active "Domínios" beside "Fora do ar", in a 222px row with an icon: the
 * label keeps its word whole on one line and the status word goes under it,
 * the dot still at the row's end. A label is never broken inside a word while
 * the status word can move instead.
 */
export const LongStatusWordBesideOneWordLabel: Story = {
  render: () => narrowRail('domains'),
  play: openFoldedRail,
};

/**
 * The same 222px row with a two-word label active, "Endereço e contato" beside
 * "Pendente": the label may take a second line, and it breaks between its
 * words only.
 */
export const LongStatusWordBesideTwoWordLabel: Story = {
  render: () => narrowRail('address'),
  play: openFoldedRail,
};
