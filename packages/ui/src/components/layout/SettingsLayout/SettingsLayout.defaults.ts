import type { SettingsLayoutBaseProps } from './SettingsLayout.base';
import { EN_US_SETTINGS_LAYOUT_LABELS } from '../../../copy/en-US.settings-layout';
import { withDefaults } from '../../../utils/withDefaults';

const DEFAULTS = {
  searchPlaceholder: EN_US_SETTINGS_LAYOUT_LABELS.searchPlaceholder,
  defaultQuery: '',
  emptySearchLabel: EN_US_SETTINGS_LAYOUT_LABELS.emptySearch,
  testIdPrefix: 'settings',
  railBreakpoint: 'md',
  navVariant: 'switcher',
  atIndex: false,
  backLabel: EN_US_SETTINGS_LAYOUT_LABELS.back,
  navigationLabel: EN_US_SETTINGS_LAYOUT_LABELS.navigation,
} satisfies Partial<SettingsLayoutBaseProps>;

/**
 * The props of either renderer with every default already applied.
 *
 * A table through `withDefaults` rather than a `= default` per destructured
 * prop: each of those is a branch, and seven of them put the component over the
 * complexity bar before it renders anything. The single cast is what buys the
 * body non-optional values — without it every use site would restate the
 * default as a `??`, which is the same default written twice and free to drift.
 */
export function withSettingsDefaults<P extends SettingsLayoutBaseProps>(
  props: P,
): P & Required<Pick<SettingsLayoutBaseProps, keyof typeof DEFAULTS>> {
  return withDefaults<SettingsLayoutBaseProps>(props, DEFAULTS) as P &
    Required<Pick<SettingsLayoutBaseProps, keyof typeof DEFAULTS>>;
}

/**
 * How the rail looks: its search field, and its frame from the breakpoint up.
 * Both default to the shape every consumer had before they existed.
 */
export function railLookOf({
  searchable = true,
  railVariant = 'divided',
}: SettingsLayoutBaseProps): Required<Pick<SettingsLayoutBaseProps, 'searchable' | 'railVariant'>> {
  return { searchable, railVariant };
}

/**
 * The navigation's accessible name: a plain-string `title`, else the host's
 * `navigationLabel`, else "Settings".
 */
export function navigationNameOf({
  title,
  navigationLabel = DEFAULTS.navigationLabel,
}: SettingsLayoutBaseProps): string {
  return typeof title === 'string' ? title : navigationLabel;
}
