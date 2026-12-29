import React from 'react';

import { Icon } from '../../../../icons/Icon';
import AddGlyph from '../../../../icons/glyphs/Add';
import GridGlyph from '../../../../icons/glyphs/GridViewOutlined';
import GroupsGlyph from '../../../../icons/glyphs/GroupsOutlined';
import ReceiptGlyph from '../../../../icons/glyphs/ReceiptLongOutlined';
import RoomServiceGlyph from '../../../../icons/glyphs/RoomServiceOutlined';
import BoardGlyph from '../../../../icons/glyphs/SpaceDashboardOutlined';
import StorefrontGlyph from '../../../../icons/glyphs/StorefrontOutlined';
import TableGlyph from '../../../../icons/glyphs/TableRestaurantOutlined';
import { Box } from '../../../layout/Box/Box';
import type { BoxProps } from '../../../layout/Box/Box.types';
import type { SectionNavAction, SectionNavDestination } from '../SectionNav.base';

/** What the stories that run on both renderers share: house icons and the neutral `Box`, no MUI. */

/** A frame of the story's own size with the bar at its foot, the way a host docks it. */
export function BarFrame({ children, ...size }: Required<Pick<BoxProps, 'width' | 'height' | 'children'>>): React.ReactElement {
  return (
    <Box {...size} maxWidth="100%" direction="column" bordered bg="default">
      <Box grow={1} />
      {children}
    </Box>
  );
}

/**
 * A screen's ACTIONS pinned at its foot — the same bar, drawn with verbs: a
 * bill being settled, one person at a time.
 *
 * `split` is DIMMED — it cannot be done yet, and a tap still reaches the host
 * so it can say why. `equal` is a TOGGLE that is on: `aria-pressed`, never
 * `aria-current`, because an action is not a page.
 */
export const ACTIONS: SectionNavDestination[] = [
  { id: 'split', label: 'Split', icon: <Icon glyph={ReceiptGlyph} />, onSelect: () => undefined, dimmed: true },
  { id: 'equal', label: 'Equally', icon: <Icon glyph={GroupsGlyph} />, onSelect: () => undefined, active: true },
  { id: 'person', label: 'Person', icon: <Icon glyph={AddGlyph} />, onSelect: () => undefined },
];

export const PAY_ALL: SectionNavAction = {
  label: 'Pay all',
  icon: <Icon glyph={StorefrontGlyph} />,
  onSelect: () => undefined,
};

/** Five places with every pair of counts, for a 320px bar. */
export const COUNTED_PLACES: SectionNavDestination[] = [
  { id: 'floor', label: 'Floor', icon: <Icon glyph={GridGlyph} />, href: '#floor' },
  { id: 'board', label: 'Board', icon: <Icon glyph={BoardGlyph} />, href: '#board', badge: 3, quietBadge: 12, active: true },
  { id: 'serve', label: 'Serve', icon: <Icon glyph={TableGlyph} />, href: '#serve', quietBadge: 4 },
  { id: 'pay', label: 'Pay', icon: <Icon glyph={ReceiptGlyph} />, href: '#pay', badge: 120, quietBadge: 120 },
  { id: 'team', label: 'Team', icon: <Icon glyph={GroupsGlyph} />, href: '#team' },
];

/** One slot in each state that takes the bar's icon, ink or press away. */
export const ACTIONS_IN_EVERY_STATE: SectionNavDestination[] = [
  { id: 'live', label: 'Person', icon: <Icon glyph={AddGlyph} />, onSelect: () => undefined },
  { id: 'off', label: 'Split', icon: <Icon glyph={ReceiptGlyph} />, onSelect: () => undefined, disabled: true },
  { id: 'busy', label: 'Print', icon: <Icon glyph={ReceiptGlyph} />, onSelect: () => undefined, loading: true },
  { id: 'why', label: 'Equally', icon: <Icon glyph={GroupsGlyph} />, onSelect: () => undefined, dimmed: true, badge: '!' },
];

/** Labels longer than a fifth of a 320px bar, in the language they are longest in, and the widest count on the last. */
export const LONG_PLACES: SectionNavDestination[] = [
  { id: 'tables', label: 'Mesas e comandas', icon: <Icon glyph={TableGlyph} />, onSelect: () => undefined, active: true },
  { id: 'reservations', label: 'Reservas de hoje', icon: <Icon glyph={GroupsGlyph} />, onSelect: () => undefined, badge: 120 },
  { id: 'service', label: 'Atendimentos', icon: <Icon glyph={RoomServiceGlyph} />, onSelect: () => undefined },
  { id: 'close', label: 'Fechamento', icon: <Icon glyph={ReceiptGlyph} />, onSelect: () => undefined, badge: 120 },
];

export const LONG_PRIMARY: SectionNavAction = {
  label: 'Adicionar itens',
  icon: <Icon glyph={AddGlyph} />,
  onSelect: () => undefined,
};
