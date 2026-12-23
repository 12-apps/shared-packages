import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import { presentActions } from './HeaderActions.base';
import type { HeaderActionItem, HeaderActionsProps } from './HeaderActions.types.native';
import { Icon } from '../../../icons/Icon.native';
import ExpandMore from '../../../icons/glyphs/ExpandMore';
import MoreHoriz from '../../../icons/glyphs/MoreHoriz';
import { inkedIcon } from '../../../icons/inked-icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { textContent } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';
import { HeaderButton, headerButtonInk } from '../HeaderButton/HeaderButton.native';

type OverflowProps = Required<Pick<HeaderActionsProps, 'moreLabel' | 'collapseBelow' | 'testIdPrefix'>> & {
  items: HeaderActionItem[];
};

/**
 * The trigger and its menu. The open state lives here, so a trigger that goes
 * away with its last action comes back closed.
 */
function Overflow({ items, moreLabel, collapseBelow, testIdPrefix }: OverflowProps): React.JSX.Element {
  const theme = useUiTheme();
  // The menu keeps its own state, since it opens from the trigger's press; this one only names it.
  const [open, setOpen] = React.useState(false);
  const ink = headerButtonInk(theme, {});
  return (
    <DropdownMenu
      dataTestId={`${testIdPrefix}-more-menu`}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      items={items.map((action) => ({
        id: action.id,
        label: textContent(action.text),
        icon: action.icon,
        disabled: action.disabled,
        dataTestId: action.dataTestId ?? action.id,
        onClick: () => action.onClick?.(),
      }))}
      trigger={
        <HeaderButton
          text={moreLabel}
          icon={<Icon glyph={MoreHoriz} size="sm" color={ink} />}
          endIcon={<Icon glyph={ExpandMore} size="sm" color={ink} />}
          collapseBelow={collapseBelow}
          aria-haspopup="menu"
          aria-expanded={open}
          dataTestId={`${testIdPrefix}-more-trigger`}
        />
      }
    />
  );
}

/**
 * The native page-header actions, by the web's rule: none draws nothing, one
 * draws its `HeaderButton`, and n draw the first as a button with the other
 * n−1 behind one `DropdownMenu`. An action keeps its test id in the menu.
 */
export function HeaderActions({
  actions,
  moreLabel,
  collapseBelow = 'md',
  testIdPrefix = 'header-actions',
}: HeaderActionsProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const [primary, ...overflow] = presentActions(actions);
  if (!primary) return null;

  return (
    <View style={[styles.row, { gap: theme.spacing(1) }]}>
      <HeaderButton
        text={primary.text}
        icon={inkedIcon(primary.icon, headerButtonInk(theme, primary))}
        onClick={() => primary.onClick?.()}
        disabled={primary.disabled}
        variant={primary.variant}
        color={primary.color}
        collapseBelow={collapseBelow}
        dataTestId={primary.dataTestId ?? primary.id}
      />
      {overflow.length > 0 ? (
        <Overflow items={overflow} moreLabel={moreLabel} collapseBelow={collapseBelow} testIdPrefix={testIdPrefix} />
      ) : null}
    </View>
  );
}

HeaderActions.displayName = 'HeaderActions';
(HeaderActions as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
});
