import * as React from 'react';
import { Platform, Pressable, Text, View, type PressableProps } from 'react-native';

import {
  BADGE_RADIUS,
  badgeStyle,
  badgeTextStyle,
  contentStyle,
  descriptionStyle,
  iconInk,
  iconSlotStyle,
  initialOf,
  initialStyle,
  labelStyle,
  rowInk,
  rowStyle,
  wordsStyle,
  type RowLook,
} from './NavigationMenu.look.native';
import { hasBadge } from './NavigationMenu.metrics';
import type { NavigationMenuItem } from './NavigationMenu.types.native';
import { Icon } from '../../../icons/Icon.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { EFFECT_GLOW } from '../../../tokens/ink.core';
import { useLinkAddress } from '../Link/Link.address';
import { isRouterClick } from '../Link/Link.helpers';
import { EXTERNAL_ANCHOR, isOpenable } from '../Link/Link.safe';
import { OneLink } from '../Link/OneLink';
import { useMove } from '../Link/useMove.native';

export interface RowProps {
  item: NavigationMenuItem;
  look: RowLook;
  /** What a parent's row says of its submenu: whether it is open, and that it opens over the page. */
  submenu?: { open: boolean; flyout: boolean };
  /** The row's own work, after the item's `onClick`. */
  onPress?: () => void;
  rowRef?: React.Ref<View>;
}

function Badge({ item: { id, badge } }: { item: NavigationMenuItem }): React.JSX.Element {
  const theme = useUiTheme();
  const reducedMotion = useReducedMotion();
  const testID = `navigation-menu-badge-${id}`;
  return (
    <View testID={testID} style={badgeStyle(theme)}>
      {typeof badge === 'number' && badge > 0 && !reducedMotion ? (
        <PulseRing
          testID={`${testID}-pulse`}
          color={EFFECT_GLOW.muiBlue}
          radius={BADGE_RADIUS}
          spread={10}
          durationMs={2000}
          fadeAt={0.7}
          opacity={0.4}
        />
      ) : null}
      <Text style={badgeTextStyle(theme)}>{badge}</Text>
    </View>
  );
}

/** The label with its description, the badge and a parent's chevron. */
function RowContent({ item, look, submenu }: RowProps): React.JSX.Element {
  const theme = useUiTheme();
  const active = Boolean(item.active);
  const bar = look.variant === 'horizontal';
  return (
    <View style={contentStyle(theme, look)}>
      <View style={wordsStyle(look, Boolean(item.description))}>
        <Text style={labelStyle(theme, look, active)}>{item.label}</Text>
        {item.description ? <Text style={descriptionStyle(theme)}>{item.description}</Text> : null}
      </View>
      {hasBadge(item.badge) ? <Badge item={item} /> : null}
      {submenu ? (
        <View aria-hidden style={{ flexShrink: 0, transform: [{ rotate: submenu.open && !bar ? '180deg' : '0deg' }] }}>
          <Icon name={bar ? 'ChevronRight' : 'ExpandMore'} size={bar ? 20 : 24} color={rowInk(theme, active, look.color)} />
        </View>
      ) : null}
    </View>
  );
}

/** The row's icon; collapsed with none, the first letter of its label. The row is named by the whole label. */
function Glyph({ item, look }: Pick<RowProps, 'item' | 'look'>): React.JSX.Element | null {
  const theme = useUiTheme();
  const active = Boolean(item.active);
  if (!item.icon && !look.collapsed) return null;
  return (
    <View aria-hidden style={iconSlotStyle(look)}>
      {item.icon ? (
        inkedIcon(item.icon, iconInk(theme, active, look.color))
      ) : (
        <Text style={initialStyle(theme, look, active)}>{initialOf(item.label)}</Text>
      )}
    </View>
  );
}

/** A browser announces the open page from `aria-current`, a device from the selected state. */
function openAria(active: boolean, role: PressableProps['role']): object {
  if (Platform.OS !== 'web') return { 'aria-selected': active };
  const currentAs = role === 'link' ? 'page' : true;
  return { 'aria-current': active ? currentAs : undefined };
}

/** What a screen reader hears beyond the row's words. */
function rowAria({ item, look, submenu }: RowProps, role: PressableProps['role']): PressableProps {
  return {
    'aria-label': look.collapsed ? item.label : undefined,
    'aria-expanded': submenu?.open,
    ...(submenu?.flyout ? webAria({ 'aria-haspopup': 'dialog' }) : {}),
    ...openAria(Boolean(item.active), role),
  };
}

function PressRow({ press, ...props }: RowProps & { press: PressableProps }): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const { item, look, rowRef } = props;
  const active = Boolean(item.active);
  const disabled = Boolean(item.disabled);
  return (
    <Pressable
      {...rowAria(props, press.role)}
      {...press}
      {...handlers}
      ref={rowRef}
      disabled={disabled}
      testID={`navigation-menu-item-${item.id}`}
      style={({ pressed }) => rowStyle(theme, look, { active, disabled, pressed, focused: focused && !disabled, open: props.submenu?.open === true })}
    >
      <Glyph item={item} look={look} />
      {look.collapsed ? null : <RowContent {...props} />}
    </Pressable>
  );
}

function ButtonRow(props: RowProps): React.JSX.Element {
  const { item, onPress } = props;
  return (
    <PressRow
      {...props}
      press={{
        role: 'button',
        onPress: (event) => {
          item.onClick?.(event);
          onPress?.();
        },
      }}
    />
  );
}

function LinkRow({ to, external, ...props }: RowProps & { to: string; external: boolean }): React.JSX.Element {
  const { item, onPress } = props;
  const { href } = useLinkAddress(to, { external, disabled: Boolean(item.disabled) });
  const move = useMove({ external });
  const newTab = item.target === '_blank';
  const inBrowser = Platform.OS === 'web';
  return (
    <PressRow
      {...props}
      press={{
        role: 'link',
        onPress: (event) => {
          item.onClick?.(event);
          // A browser follows an address outside the app, or in another tab, on its own.
          if (isRouterClick(event) && !(inBrowser && (external || newTab))) {
            event.preventDefault();
            move(to, external);
          }
          onPress?.();
        },
        // react-native-web draws a pressable with an address as an anchor; a device has none to show.
        ...(inBrowser && href !== undefined ? { href, hrefAttrs: newTab ? EXTERNAL_ANCHOR : undefined } : {}),
      }}
    />
  );
}

/** One row: a link when it has an address it may open and no children of its own, else a button. */
export function NavigationMenuRow(props: RowProps): React.JSX.Element {
  const { item, submenu } = props;
  const inApp = Boolean(item.href) && isOpenable(item.href!);
  if (!item.href || submenu || !(inApp || isOpenable(item.href, { external: true }))) return <ButtonRow {...props} />;
  const to = item.href;
  // Only a row with a submenu is an anchor for one, so a link's `rowRef` is free.
  return <OneLink<View> external={!inApp}>{(row) => <LinkRow {...props} rowRef={row} to={to} external={!inApp} />}</OneLink>;
}
