import * as React from 'react';
import {
  Platform,
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type Insets,
  type ViewStyle,
} from 'react-native';

import {
  activeGlassStyle,
  crumbBoxStyle,
  crumbHeight,
  crumbInk,
  crumbTextStyle,
  pressStateStyle,
  tapReach,
  type CrumbLook,
  type CrumbState,
} from './Breadcrumbs.look.native';
import { crumbTarget, menuPressEvent, MoveScope, pressCrumb } from './Breadcrumbs.move.native';
import type { BreadcrumbItem } from './Breadcrumbs.types.native';
import type { BreadcrumbCopy } from '../../../copy';
import { iconSize } from '../../../icons/Icon.types';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { renderTextChildren } from '../../../platform/text-children';
import { DropdownMenu } from '../DropdownMenu/DropdownMenu.native';

type TestId = (suffix: string, own?: string) => string;

function CrumbIcon({ item, home, look, active, state }: { item: BreadcrumbItem; home: boolean; look: CrumbLook; active: boolean; state?: CrumbState }) {
  if (item.icon) return <View aria-hidden>{renderTextChildren(item.icon, crumbTextStyle(look, active, state))}</View>;
  if (!home) return null;
  const large = look.size === 'lg' || look.size === 'xl';
  return <Icon name="Home" size={iconSize(large ? 'md' : 'sm')} color={crumbInk(look, active, state)} />;
}

interface CrumbProps {
  item: BreadcrumbItem;
  home: boolean;
  look: CrumbLook;
  testID: string;
}

function ActiveCrumb({ item, home, look, testID }: CrumbProps) {
  return (
    <View testID={testID} aria-current="page" style={[crumbBoxStyle(look), activeGlassStyle(look)]}>
      <CrumbIcon item={item} home={home} look={look} active />
      <Text style={crumbTextStyle(look, true)}>{item.label}</Text>
    </View>
  );
}

/** A crumb that goes nowhere: a name in the trail, nothing to press. */
const isDead = (item: BreadcrumbItem): boolean => !item.href && !item.onClick;

function TextCrumb({ item, home, look, testID }: CrumbProps) {
  return (
    <View testID={testID} style={crumbBoxStyle(look)}>
      <CrumbIcon item={item} home={home} look={look} active={false} />
      <Text aria-label={item.ariaLabel} style={crumbTextStyle(look, false)}>
        {item.label}
      </Text>
    </View>
  );
}

function LinkCrumb({ item, home, look, testID }: CrumbProps) {
  const target = crumbTarget(item.href);
  const { focused, handlers } = useFocusRing();
  const reach = tapReach(crumbHeight(look));
  return (
    <MoveScope needed={target !== undefined} external={target?.external === true} path={target?.external ? undefined : target?.to}>
      {(move, bound) => {
        const href = target?.external ? target.to : bound;
        return (
          <Pressable
            role="link"
            aria-label={item.ariaLabel || item.label}
            testID={testID}
            hitSlop={{ top: reach, bottom: reach }}
            onPress={(event: GestureResponderEvent) => pressCrumb(item, event, { target, move })}
            {...handlers}
            // react-native-web draws a pressable with an address as an anchor; a device has none to show.
            {...(Platform.OS === 'web' && href !== undefined ? { href } : {})}
            style={({ pressed }) => [crumbBoxStyle(look), pressStateStyle(look, { pressed, focused })]}
          >
            {({ pressed }) => (
              <>
                <CrumbIcon item={item} home={home} look={look} active={false} state={{ pressed, focused }} />
                <Text style={crumbTextStyle(look, false, { pressed, focused })}>{item.label}</Text>
              </>
            )}
          </Pressable>
        );
      }}
    </MoveScope>
  );
}

interface TriggerProps {
  look: CrumbLook;
  label: string;
  expanded: boolean;
  testID: string;
  /** From `DropdownMenu`, which hands its trigger the toggle under both names. */
  onPress?: () => void;
}

const CollapsedTrigger = React.forwardRef<View, TriggerProps>(function CollapsedTrigger(
  { look, label, expanded, testID, onPress },
  ref,
) {
  const { focused, handlers } = useFocusRing();
  const glyph = iconSize('md');
  const padding = (crumbBoxStyle(look).paddingHorizontal as number) * 2;
  const slop: Insets = {
    top: tapReach(crumbHeight(look)),
    bottom: tapReach(crumbHeight(look)),
    left: tapReach(glyph + padding),
    right: tapReach(glyph + padding),
  };
  return (
    <Pressable
      ref={ref}
      role="button"
      aria-label={label}
      aria-expanded={expanded}
      {...webAria({ 'aria-haspopup': 'menu' })}
      testID={testID}
      hitSlop={slop}
      onPress={onPress}
      {...handlers}
      style={({ pressed }) => [crumbBoxStyle(look), pressStateStyle(look, { pressed, focused })]}
    >
      {({ pressed }) => <Icon name="MoreHoriz" size={glyph} color={crumbInk(look, false, { pressed, focused })} />}
    </Pressable>
  );
});

function CollapsedCrumbs({ items, look, copy, testId }: { items: BreadcrumbItem[]; look: CrumbLook; copy: BreadcrumbCopy; testId: TestId }) {
  const [open, setOpen] = React.useState(false);
  const targets = items.map((item) => crumbTarget(item.href));
  const moving = targets.filter((target) => target !== undefined);
  return (
    <MoveScope needed={moving.length > 0} external={moving.every((target) => target.external)}>
      {(move) => (
        <DropdownMenu
          dataTestId={testId('collapsed-menu-items')}
          onOpen={() => setOpen(true)}
          onClose={() => setOpen(false)}
          items={items.map((item, index) => ({
            id: `${index}`,
            label: item.label,
            disabled: isDead(item),
            dataTestId: testId(`collapsed-item-${index}`),
            onClick: () => pressCrumb(item, menuPressEvent(), { target: targets[index], move }),
          }))}
          trigger={
            <CollapsedTrigger look={look} label={copy.showMore} expanded={open} testID={testId('collapsed-menu')} />
          }
        />
      )}
    </MoveScope>
  );
}

function EllipsisCrumb({ label, look, copy, testID }: { label: string; look: CrumbLook; copy: BreadcrumbCopy; testID: string }) {
  return (
    <Text
      testID={testID}
      aria-label={copy.moreItems}
      style={{ ...crumbTextStyle(look, false), paddingHorizontal: look.theme.spacing(1) }}
    >
      {label}
    </Text>
  );
}

export interface BreadcrumbEntryProps {
  item: BreadcrumbItem;
  index: number;
  isLast: boolean;
  /** The crumbs the menu hides; the second place of the trail is its trigger. */
  collapsedItems: BreadcrumbItem[];
  showHomeIcon: boolean;
  look: CrumbLook;
  copy: BreadcrumbCopy;
  testId: TestId;
}

const LIST_ITEM: ViewStyle = { flexDirection: 'row', flexShrink: 1, minWidth: 0, maxWidth: '100%' };

/** One place of the trail: the collapsed menu, the ellipsis, the current crumb, a link or a plain name. */
export function BreadcrumbEntry({ item, index, isLast, collapsedItems, showHomeIcon, look, copy, testId }: BreadcrumbEntryProps) {
  const crumb = { item, home: index === 0 && showHomeIcon, look };
  const content = (): React.JSX.Element => {
    if (index === 1 && collapsedItems.length > 0) {
      return <CollapsedCrumbs items={collapsedItems} look={look} copy={copy} testId={testId} />;
    }
    if (item.isEllipsis) {
      return <EllipsisCrumb label={item.label} look={look} copy={copy} testID={testId('ellipsis')} />;
    }
    if (item.active || isLast) return <ActiveCrumb {...crumb} testID={testId(`item-${index}`, item.dataTestId)} />;
    const Crumb = isDead(item) ? TextCrumb : LinkCrumb;
    return <Crumb {...crumb} testID={testId(`link-${index}`, item.dataTestId)} />;
  };
  return (
    <View role="listitem" style={LIST_ITEM}>
      {content()}
    </View>
  );
}
