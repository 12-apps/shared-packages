import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import { SCHEDULE_NAME_METRICS } from './ScheduleGrid.metrics';
import {
  focusRingStyle,
  metaTextStyle,
  nameButtonReach,
  nameButtonStyle,
  nameTextStyle,
  type GridLook,
} from './ScheduleGrid.styles.native';
import type { ScheduleGridRow } from './ScheduleGrid.types';
import { flatChildren } from '../../../platform/flat-children';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { renderTextChildren } from '../../../platform/text-children';

/** What a row says about its person, in both views. */
export type ScheduleNameRow = Omit<ScheduleGridRow, 'id' | 'total'>;

interface ScheduleNameCellProps {
  row: ScheduleNameRow;
  look: Pick<GridLook, 'theme' | 'scale'>;
  /** The view's type sizes (design px) and the space above the chips (spacing units). */
  sizes: { name: number; meta: number; chipsTop: number };
}

function NameButton({ row, look, size }: { row: ScheduleNameRow; look: ScheduleNameCellProps['look']; size: number }): React.JSX.Element {
  const { focused, handlers } = useFocusRing();
  const { theme, scale } = look;
  const reach = nameButtonReach(scale);
  return (
    <Pressable
      {...handlers}
      role="button"
      aria-label={row.labelAccessible}
      onPress={row.onLabelClick}
      hitSlop={{ top: reach, bottom: reach }}
      style={[nameButtonStyle(scale), focusRingStyle(look, focused, SCHEDULE_NAME_METRICS.button.ringOffset)]}
    >
      {({ pressed }) => (
        <Text numberOfLines={2} style={[nameTextStyle(theme, size), pressed ? { textDecorationLine: 'underline' } : null]}>
          {row.label}
        </Text>
      )}
    </Pressable>
  );
}

/** The host's chips under the meta: one line, each shrinking to what is left. */
function Chips({ children, look, sizes }: { children: React.ReactNode } & Pick<ScheduleNameCellProps, 'look' | 'sizes'>): React.JSX.Element {
  const { theme } = look;
  const text = nameTextStyle(theme, sizes.meta);
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing(0.75), marginTop: theme.spacing(sizes.chipsTop), overflow: 'hidden' }}>
      {flatChildren(children).map(({ key, child }) => (
        <View key={key} style={{ flexShrink: 1, minWidth: 0, maxWidth: '100%' }}>
          {renderTextChildren(child, text, 1)}
        </View>
      ))}
    </View>
  );
}

/**
 * What a schedule row's first column holds: the name (a button when the host
 * acts on it), its adornment, its meta line and its chips. One part for the
 * week grid and the day ruler; the view owns the box round it.
 */
export function ScheduleNameCell({ row, look, sizes }: ScheduleNameCellProps): React.JSX.Element {
  const { theme } = look;
  const name = row.onLabelClick ? (
    <NameButton row={row} look={look} size={sizes.name} />
  ) : (
    <Text numberOfLines={2} style={nameTextStyle(theme, sizes.name)}>
      {row.label}
    </Text>
  );
  return (
    <>
      {row.nameAdornment ? (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.spacing(0.75), rowGap: theme.spacing(0.25) }}
        >
          <View style={{ flexShrink: 1, minWidth: 0, maxWidth: '100%' }}>{name}</View>
          <View style={{ flexShrink: 0 }}>{renderTextChildren(row.nameAdornment, nameTextStyle(theme, sizes.name))}</View>
        </View>
      ) : (
        name
      )}
      {row.meta ? (
        <Text numberOfLines={2} style={metaTextStyle(theme, sizes.meta, row.metaTone ?? 'default')}>
          {row.meta}
        </Text>
      ) : null}
      {row.chips ? (
        <Chips look={look} sizes={sizes}>
          {row.chips}
        </Chips>
      ) : null}
    </>
  );
}
