import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import type { SettingsNavItem } from './SettingsLayout.base';
import type { SettingsShape } from './SettingsLayout.shape.native';
import {
  backLabelStyle,
  backLinkStyle,
  focusRing,
  panelStyle,
  sectionDescriptionStyle,
  sectionHeaderStyle,
  sectionTitleStyle,
  SHRINKS,
  squareBackStyle,
} from './SettingsLayout.shell.native';
import { SettingsPane } from './SettingsPane.native';
import { SettingsSectionChips } from './SettingsSectionChips.native';
import { leavesApp, useLinkPress } from './useLinkPress.native';
import type { SettingsFocusParts } from './useSettingsFocus.native';
import { Icon } from '../../../icons/Icon.native';
import { iconSize } from '../../../icons/Icon.types';
import { webAria } from '../../../platform/aria';
import { asPage } from '../../../platform/as-page.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { OneLink } from '../../navigation/Link/OneLink';
import { rowPressWash } from '../RowButton/RowButton.native';

interface BackProps {
  href: string;
  backLabel: string;
  testIdPrefix: string;
  parts: SettingsFocusParts;
}

function BoundBack({ href, backLabel, testIdPrefix, parts, square }: BackProps & { square: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const { text } = theme.palette;
  return (
    <Pressable
      ref={parts.back}
      {...useLinkPress(href)}
      onFocus={(event) => {
        handlers.onFocus(event);
        parts.holder.onFocus(event);
      }}
      onBlur={() => {
        handlers.onBlur();
        parts.holder.onBlur();
      }}
      aria-label={backLabel}
      testID={`${testIdPrefix}-back`}
      style={({ pressed }) => [
        square ? squareBackStyle(theme) : backLinkStyle(theme),
        rowPressWash(theme, pressed, false, false),
        focused ? focusRing(theme) : null,
      ]}
    >
      <Icon name="ChevronLeft" size={iconSize('sm')} color={square ? text.primary : text.secondary} />
      {square ? null : <Text style={backLabelStyle(theme)}>{backLabel}</Text>}
    </Pressable>
  );
}

/** The way back to the area's index: a plain link, or the square button of the section's header. */
function BackControl(props: BackProps & { square: boolean }): React.JSX.Element {
  return <OneLink external={leavesApp(props.href)} drawn={props.parts.back}>{() => <BoundBack {...props} />}</OneLink>;
}

/** Where you are, and the way back beside it. */
const SectionHeader = asPage(function SectionHeader({ title, description, ...back }: BackProps & { title: string; description?: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={`${back.testIdPrefix}-section-header`} style={sectionHeaderStyle(theme)}>
      <BackControl {...back} square />
      <View style={SHRINKS}>
        <Text role="heading" {...webAria({ 'aria-level': 2 })} numberOfLines={2} style={sectionTitleStyle(theme)}>
          {title}
        </Text>
        {description ? (
          <Text numberOfLines={2} style={sectionDescriptionStyle(theme)}>
            {description}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

interface SectionNavProps {
  indexHref?: string;
  backLabel: string;
  /** Turns the plain way back into the compact header. */
  sectionTitle?: string;
  sectionDescription?: string;
  ariaLabel: string;
  sectionChips?: SettingsNavItem[];
  activeItemId?: string;
  onSelectItem?: (id: string) => void;
  testIdPrefix: string;
  parts: SettingsFocusParts;
}

export interface SettingsPanelProps extends SectionNavProps {
  shape: SettingsShape;
  fill: boolean;
  children: React.ReactNode;
}

/** What stands over an open section while no rail is on screen: the way back, then its siblings. */
function SectionNav({
  indexHref,
  backLabel,
  sectionTitle,
  sectionDescription,
  sectionChips = [],
  parts,
  ...strip
}: SectionNavProps): React.JSX.Element {
  const { spacing } = useUiTheme();
  const back = { backLabel, testIdPrefix: strip.testIdPrefix, parts };
  return (
    <>
      {indexHref === undefined ? null : sectionTitle === undefined ? (
        <BackControl {...back} href={indexHref} square={false} />
      ) : (
        <SectionHeader {...back} href={indexHref} title={sectionTitle} description={sectionDescription} />
      )}
      {sectionChips.length > 0 ? (
        <View {...parts.holder} style={{ marginBottom: spacing(1), minWidth: 0 }}>
          <SettingsSectionChips {...strip} items={sectionChips} />
        </View>
      ) : null}
    </>
  );
}

/** The central column. `children` keeps its place in the tree at every width, so a resize never remounts it. */
export function SettingsPanel({ shape, fill, children, ...nav }: SettingsPanelProps): React.JSX.Element {
  return (
    <SettingsPane
      nodeRef={nav.parts.panel}
      fill={fill}
      wide={shape.wide}
      testID={`${nav.testIdPrefix}-panel`}
      style={panelStyle(shape)}
    >
      {shape.section ? <SectionNav {...nav} /> : null}
      {children}
    </SettingsPane>
  );
}
