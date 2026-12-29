import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import {
  collapseControlStyle,
  endPanelStyle,
  iconInk,
  iconSlotStyle,
  labelStyle,
  logoBarStyle,
  megaCellStyle,
  megaGap,
  megaGridStyle,
  megaRuleStyle,
  megaSectionStyle,
  megaStripStyle,
  megaTitleStyle,
  sheetStyle,
  shellStyle,
  type RowLook,
} from './NavigationMenu.look.native';
import { megaColumns, resolveNavigationProps, type ResolvedNavigationProps } from './NavigationMenu.metrics';
import type { NavigationMenuItem as Item, NavigationMenuProps } from './NavigationMenu.types.native';
import { NavigationMenuItem } from './NavigationMenuItem.native';
import { EN_US_NAVIGATION_MENU_LABELS } from '../../../copy/en-US/navigation-menu';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { asPage } from '../../../platform/as-page.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';

/** The controls beside the items are drawn at the default size, whatever theirs is. */
const CONTROL_SIZE = 'md';

/** The caller's node, a bare word in it drawn as body text. */
function Slot({ children }: React.PropsWithChildren): React.JSX.Element {
  const { palette } = useUiTheme();
  return <>{renderTextChildren(children, { color: palette.text.primary })}</>;
}

function LogoBar({ logo, look }: { logo: React.ReactNode; look: RowLook }): React.JSX.Element {
  const theme = useUiTheme();
  const { collapsed } = look;
  return (
    <View style={logoBarStyle(theme, collapsed, look.color)}>
      {collapsed ? <Icon name="Menu" size={24} color={theme.palette.text.primary} /> : <Slot>{logo}</Slot>}
    </View>
  );
}

interface CollapseControlProps {
  look: RowLook;
  label?: string;
  expandLabel?: string;
  onToggle: () => void;
}

function CollapseControl({
  look,
  label = EN_US_NAVIGATION_MENU_LABELS.collapse,
  expandLabel = EN_US_NAVIGATION_MENU_LABELS.expand,
  onToggle,
}: CollapseControlProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const { collapsed, color } = look;
  const plain: RowLook = { ...look, size: CONTROL_SIZE };
  return (
    <Pressable
      {...handlers}
      role="button"
      // Collapsed, the control is its icon alone, so the name has to be given.
      aria-label={collapsed ? expandLabel : undefined}
      aria-expanded={!collapsed}
      testID="navigation-menu-collapse"
      onPress={onToggle}
      style={({ pressed }) => collapseControlStyle(theme, { collapsed, pressed, focused, color })}
    >
      <View aria-hidden style={iconSlotStyle(plain)}>
        <Icon name="Menu" size={24} color={iconInk(theme, false)} />
      </View>
      {collapsed ? null : (
        <Text style={[labelStyle(theme, plain, false), { flexShrink: 1, marginVertical: 4 }]}>{label}</Text>
      )}
    </Pressable>
  );
}

interface ListProps {
  items: readonly Item[];
  look: RowLook;
  showDividers: boolean;
}

/** The items: a column that scrolls when its place is shorter, or a bar that scrolls sideways when it is narrower. */
function MenuList({ items, look, showDividers }: ListProps): React.JSX.Element {
  const bar = look.variant === 'horizontal';
  const { width, onLayout } = useMeasure();
  return (
    <ScrollView
      horizontal={bar}
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      onLayout={onLayout}
      style={{ flexGrow: 0, flexShrink: 1 }}
    >
      <View role="list" style={bar ? { flexDirection: 'row', alignItems: 'center' } : { flexGrow: 1, flexShrink: 1 }}>
        {items.map((item, index) => (
          <NavigationMenuItem
            key={item.id}
            item={item}
            look={look}
            level={0}
            divided={showDividers && index > 0}
            maxWidth={width ?? undefined}
          />
        ))}
      </View>
    </ScrollView>
  );
}

type BodyProps = ResolvedNavigationProps<NavigationMenuProps> & { look: RowLook; onToggle: () => void };

/** The column and the bar. The logo and the collapse control belong to the column alone. */
function ListBody({ look, onToggle, ...props }: BodyProps): React.JSX.Element {
  const { logo, collapsible, collapseLabel, expandLabel, endContent } = props;
  const column = look.variant === 'vertical';
  return (
    <>
      {logo && column ? <LogoBar logo={logo} look={look} /> : null}
      {collapsible && column ? (
        <CollapseControl look={look} label={collapseLabel} expandLabel={expandLabel} onToggle={onToggle} />
      ) : null}
      {/* A menu that turns from a column into a bar, or back, starts with its submenus closed. */}
      <MenuList key={look.variant} items={props.items} look={look} showDividers={props.showDividers} />
      <EndPanel endContent={endContent} />
    </>
  );
}

/** What the caller puts after the items, on a panel of its own. */
function EndPanel({ endContent }: { endContent: React.ReactNode }): React.JSX.Element | null {
  const theme = useUiTheme();
  if (!endContent) return null;
  return (
    <View style={endPanelStyle(theme)}>
      <Slot>{endContent}</Slot>
    </View>
  );
}

interface MegaSectionProps {
  section: Item;
  look: RowLook;
  showDividers: boolean;
}

/** One titled group of the `mega` menu. Of the section itself only its label and children are read. */
const MegaSection = asPage(function MegaSection({ section, look, showDividers }: MegaSectionProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={`navigation-menu-section-${section.id}`} style={megaSectionStyle(theme)}>
      <View aria-hidden style={megaStripStyle(theme, look.color)} />
      <Text role="heading" {...webAria({ 'aria-level': 6 })} style={megaTitleStyle(theme, look.color)}>
        {section.label}
      </Text>
      <View aria-hidden style={megaRuleStyle(theme, look.color)} />
      <View role="list">
        {section.children?.map((item, index) => (
          <NavigationMenuItem key={item.id} item={item} look={look} level={0} divided={showDividers && index > 0} />
        ))}
      </View>
    </View>
  );
});

/** The sections in as many columns as fit the width the grid was given, never the window's, then the end panel. */
function MegaBody({ items, logo, look, showDividers, endContent }: BodyProps): React.JSX.Element {
  const theme = useUiTheme();
  const { width, onLayout } = useMeasure();
  const columns = megaColumns(width, items.length, megaGap(theme));
  return (
    <>
      {logo ? <LogoBar logo={logo} look={look} /> : null}
      <View style={{ padding: megaGap(theme) }}>
        <View onLayout={onLayout}>
          <View style={megaGridStyle(theme)}>
            {items.map((section) => (
              <View key={section.id} style={megaCellStyle(theme, columns)}>
                <MegaSection section={section} look={look} showDividers={showDividers} />
              </View>
            ))}
          </View>
        </View>
      </View>
      <EndPanel endContent={endContent} />
    </>
  );
}

/** What is the menu's own of its props; the rest is the view's. */
function viewProps(props: ResolvedNavigationProps<NavigationMenuProps>): object {
  const {
    variant: _variant,
    items: _items,
    color: _color,
    size: _size,
    minimal: _minimal,
    collapsible: _collapsible,
    collapsed: _collapsed,
    onCollapseChange: _onCollapseChange,
    collapseLabel: _collapseLabel,
    expandLabel: _expandLabel,
    logo: _logo,
    endContent: _endContent,
    maxWidth: _maxWidth,
    showDividers: _showDividers,
    style: _style,
    ...rest
  } = props;
  return withoutTestIdProps(rest);
}

const Menu = React.forwardRef<View, NavigationMenuProps>((given, ref) => {
  const props = resolveNavigationProps(given);
  const { variant, size, minimal, color, onCollapseChange, maxWidth, style } = props;
  const theme = useUiTheme();
  const [ownCollapsed, setOwnCollapsed] = React.useState(false);

  // Controlled when the caller passes `collapsed`, uncontrolled otherwise.
  const controlled = props.collapsed !== undefined;
  const mega = variant === 'mega';
  const collapsed = !mega && (props.collapsed ?? ownCollapsed);
  const look: RowLook = { variant, size, minimal, collapsed, color: color ?? 'primary' };
  const Body = mega ? MegaBody : ListBody;

  const toggle = (): void => {
    if (!controlled) setOwnCollapsed(!collapsed);
    onCollapseChange?.(!collapsed);
  };

  return (
    <View
      {...viewProps(props)}
      ref={ref}
      testID={resolveTestId(props, 'navigation-menu')}
      style={[shellStyle(theme, look), mega && maxWidth !== undefined ? { maxWidth } : null, style]}
    >
      <View style={sheetStyle(theme, look)}>
        <Body {...props} look={look} onToggle={toggle} />
      </View>
    </View>
  );
});

Menu.displayName = 'NavigationMenu';
(Menu as InlineLevel).inlineLevel = false;

/** Its sheet is the page's paper; `minimal` draws none. */
export const NavigationMenu = asPage(Menu, ({ minimal }) => ({ off: minimal }));
