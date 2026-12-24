import * as React from 'react';
import { useWindowDimensions, View, type TextStyle, type ViewStyle } from 'react-native';

import type { BreadcrumbItemBase } from './Breadcrumbs.base';
import { BreadcrumbEntry } from './BreadcrumbEntry.native';
import { collapseItems } from './Breadcrumbs.collapse';
import { makeTestId, resolveBreadcrumbsProps } from './Breadcrumbs.defaults';
import { barGround, barStyle, listStyle, type CrumbLook } from './Breadcrumbs.look.native';
import { DEFAULT_SEPARATOR_PX, SEPARATOR_ALPHA, separatorGap } from './Breadcrumbs.metrics';
import type { BreadcrumbItem, BreadcrumbsProps } from './Breadcrumbs.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import { iconSize, type IconName } from '../../../icons/Icon.types';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { InlineLevel } from '../../../platform/inline-level';

type SeparatorType = NonNullable<BreadcrumbsProps['separatorType']>;

const GLYPH: Record<SeparatorType, { icon: IconName; px: number } | { text: string }> = {
  default: { icon: 'ArrowForwardIos', px: DEFAULT_SEPARATOR_PX },
  arrow: { icon: 'NavigateNext', px: iconSize('sm') },
  chevron: { icon: 'ChevronRight', px: iconSize('sm') },
  slash: { text: '/' },
  dot: { text: '•' },
  pipe: { text: '|' },
};

interface SeparatorProps {
  look: CrumbLook;
  type: SeparatorType;
  color: NonNullable<BreadcrumbsProps['color']>;
  /** The caller's own mark, which wins over `type`. */
  custom: React.ReactNode;
}

function Separator({ look: { theme, size }, type, color, custom }: SeparatorProps): React.JSX.Element {
  const ink = color === 'neutral' ? theme.palette.text.secondary : theme.palette[color].main;
  const text: TextStyle = { ...muiTypeStyle(theme, 'body1'), color: ink };
  const glyph = GLYPH[type];
  const style: ViewStyle = {
    marginHorizontal: theme.spacing(separatorGap(size)),
    // The web fades a built-in mark twice, once on the glyph and once round it.
    opacity: custom ? SEPARATOR_ALPHA : SEPARATOR_ALPHA * SEPARATOR_ALPHA,
  };
  const builtIn = 'icon' in glyph ? <Icon name={glyph.icon} size={glyph.px} color={ink} /> : renderTextChildren(glyph.text, text);
  return (
    <View aria-hidden style={style}>
      {custom ? renderTextChildren(custom, text) : builtIn}
    </View>
  );
}

type EntryProps = React.ComponentProps<typeof BreadcrumbEntry>;

interface TrailProps extends Omit<EntryProps, 'item' | 'index' | 'isLast'> {
  displayItems: BreadcrumbItemBase[];
  separatorType: SeparatorType;
  separator: React.ReactNode;
  color: SeparatorProps['color'];
}

/** The crumbs and the marks between them, in the theme of the bar they lie on. */
function Trail({ displayItems, separatorType, separator, color, look: outside, ...entry }: TrailProps): React.JSX.Element {
  const look: CrumbLook = { ...outside, theme: useUiTheme() };
  return (
    <>
      {displayItems.map((item, index) => (
        <React.Fragment key={index}>
          {index > 0 && <Separator look={look} type={separatorType} color={color} custom={separator} />}
          <BreadcrumbEntry {...entry} item={item} index={index} isLast={index === displayItems.length - 1} look={look} />
        </React.Fragment>
      ))}
    </>
  );
}

/**
 * The native `Breadcrumbs`: the same trail, collapse rule and test ids as the
 * web. A crumb with an `href` moves through the host's `NavigationProvider`,
 * as `Link` does; one with only an `onClick` needs no provider.
 */
export const Breadcrumbs = React.forwardRef<View, BreadcrumbsProps>(function Breadcrumbs(props, ref) {
  const {
    variant,
    separatorType,
    items,
    separator,
    maxItems,
    showHomeIcon,
    size,
    color,
    elevation,
    collapseBehavior,
    mobileMaxItems,
    ariaLabel,
    copy,
    style,
    ...ids
  } = resolveBreadcrumbsProps(props);
  const theme = useUiTheme();
  const { width } = useWindowDimensions();
  const look: CrumbLook = { theme, size, variant, narrow: width < theme.breakpoints.sm };
  const { displayItems, collapsedItems } = collapseItems<BreadcrumbItem>({
    items,
    effectiveMaxItems: look.narrow ? mobileMaxItems : maxItems,
    collapseBehavior,
  });
  const testID = resolveTestId(ids);
  const testId = makeTestId(testID);

  return (
    <View
      ref={ref}
      role="navigation"
      aria-label={ariaLabel || EN_US_UI_LABELS.breadcrumbs.navigation}
      testID={testID || 'breadcrumbs'}
      style={[barStyle(look, elevation), style]}
    >
      <View role="list" style={listStyle(look)}>
        <OnPageTheme paper={variant === 'elevated'} fill={barGround(look)}>
          <Trail
            displayItems={displayItems}
            collapsedItems={collapsedItems}
            showHomeIcon={showHomeIcon}
            separatorType={separatorType}
            separator={separator}
            color={color}
            look={look}
            copy={copy}
            testId={testId}
          />
        </OnPageTheme>
      </View>
    </View>
  );
});

Breadcrumbs.displayName = 'Breadcrumbs';
(Breadcrumbs as InlineLevel).inlineLevel = false;
