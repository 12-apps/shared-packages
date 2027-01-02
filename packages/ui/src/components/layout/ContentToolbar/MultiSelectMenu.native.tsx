import * as React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';

import type { MultiSelectExtraOption, MultiSelectOption } from './MultiSelectDropdown.base';
import { menuInks } from './MultiSelectDropdown.look.native';
import { MULTI_SELECT } from './MultiSelectDropdown.metrics';
import { Icon } from '../../../icons/Icon.native';
import { webClick } from '../../../platform/aria';
import { useKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import type { AnchorRect } from '../../../platform/anchor-placement';
import { useAnchorRect, useAnchoredPanel, type AnchorSource } from '../../../platform/use-anchored-panel.native';
import { webKeyDown, webKeyDownCapture } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { popoverPaper } from '../../data-display/Popover/Popover.look.native';
import { POPOVER_EDGE_GAP } from '../../data-display/Popover/Popover.metrics';
import { Button } from '../../form/Button/Button.native';
import { CHECKBOX_PADDING } from '../../form/Checkbox/Checkbox.metrics';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { Input } from '../../form/Input/Input.native';
import { TopLayer } from '../../utility/TopLayer/TopLayer.native';

/** MUI's `MenuItem` on a phone: a row never shorter than a touch target. */
const ROW_MIN_HEIGHT = 48;

export interface MultiSelectMenuProps<TValue extends string> {
  anchorRef: React.RefObject<View | null>;
  open: boolean;
  close: () => void;
  label: string;
  /** The options the search leaves. */
  options: MultiSelectOption<TValue>[];
  selected: ReadonlySet<TValue>;
  onToggle: (value: TValue, checked: boolean) => void;
  extraOptions?: MultiSelectExtraOption[] | undefined;
  extraOptionsHeading: string;
  clearText: string;
  clearDisabled: boolean;
  onClear: () => void;
  showSearch: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  searchPlaceholder: string;
  noResultsLabel: string;
  /** As wide as the trigger and flush with its left edge (stacked select). */
  matchAnchorWidth: boolean;
  /** Keep the place it opened at whatever the trigger does (a pill that names its selection). */
  staysPut: boolean;
  testId?: string | undefined;
}

type Inks = ReturnType<typeof menuInks>;

interface RowProps {
  label: string;
  count?: number | undefined;
  checked: boolean;
  onToggle: (next: boolean) => void;
  inks: Inks;
}

/** One row: the whole of it is the checkbox a screen reader hears; the box is its picture. */
function CheckboxRow({ label, count, checked, onToggle, inks }: RowProps): React.JSX.Element {
  const theme = useUiTheme();
  const font = { fontFamily: theme.typography.fontFamily, fontSize: MULTI_SELECT.row.fontSize };
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      aria-label={count == null ? label : `${label} (${count})`}
      onPress={() => onToggle(!checked)}
      // The menu opens on the trigger's Enter and takes the focus while the key
      // is still down: a repeat must not begin a press here.
      {...webKeyDownCapture((event) => {
        if (event.repeat && event.key === 'Enter') event.stopPropagation();
      })}
      {...webKeyDown((event) => {
        if (event.key !== ' ') return;
        // Or a browser scrolls the list too, and the row leaves the view.
        event.preventDefault();
        // A held key repeats; one press is one toggle.
        if (!event.repeat) onToggle(!checked);
      })}
      style={({ pressed }) => [
        styles.row,
        { gap: theme.spacing(1), paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(0.75) },
        pressed ? { backgroundColor: inks.pressed } : null,
      ]}
    >
      <View aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.box}>
        <Checkbox checked={checked} size="sm" tabIndex={-1} />
      </View>
      <Text style={[styles.rowText, font, { color: inks.text }]}>
        {label}
        {count == null ? null : <Text style={{ color: inks.muted }}> ({count})</Text>}
      </Text>
    </Pressable>
  );
}

/** The checkbox list, the "no results" line and the "Options" section. */
function Rows<TValue extends string>(props: MultiSelectMenuProps<TValue> & { inks: Inks }): React.JSX.Element {
  const { options, selected, onToggle, extraOptions = [], inks } = props;
  const theme = useUiTheme();
  const family = theme.typography.fontFamily;
  const padded: ViewStyle = { paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(0.75) };
  return (
    <>
      {options.length === 0 && props.showSearch ? (
        <View testID={props.testId === undefined ? undefined : `${props.testId}-no-results`} style={[styles.row, padded]}>
          <Text style={{ color: inks.muted, fontFamily: family, fontSize: MULTI_SELECT.noResults.fontSize }}>
            {props.noResultsLabel}
          </Text>
        </View>
      ) : (
        options.map((option) => (
          <CheckboxRow
            key={option.value}
            label={option.label}
            count={option.count}
            checked={selected.has(option.value)}
            onToggle={(next) => onToggle(option.value, next)}
            inks={inks}
          />
        ))
      )}
      {extraOptions.length > 0 ? (
        <>
          <View style={[styles.divider, { backgroundColor: theme.palette.divider, marginVertical: theme.spacing(1) }]} />
          <Text
            role="heading"
            style={{
              color: inks.muted,
              fontFamily: family,
              fontSize: MULTI_SELECT.heading.fontSize,
              fontWeight: String(MULTI_SELECT.heading.fontWeight) as '600',
              paddingHorizontal: theme.spacing(1),
              paddingVertical: theme.spacing(0.75),
            }}
          >
            {props.extraOptionsHeading}
          </Text>
          {extraOptions.map((extra) => (
            <CheckboxRow
              key={extra.id}
              label={extra.label}
              checked={extra.checked}
              onToggle={extra.onCheckedChange}
              inks={inks}
            />
          ))}
        </>
      ) : null}
    </>
  );
}

function SearchField<TValue extends string>(props: MultiSelectMenuProps<TValue> & { inks: Inks }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={{ paddingHorizontal: theme.spacing(1), paddingVertical: theme.spacing(0.75) }}>
      <Input
        autoFocus
        size="sm"
        value={props.query}
        onChangeText={props.onQueryChange}
        placeholder={props.searchPlaceholder}
        aria-label={props.searchPlaceholder}
        data-testid={props.testId === undefined ? undefined : `${props.testId}-search`}
        startAdornment={<Icon name="Search" size={MULTI_SELECT.search.icon} color={props.inks.muted} />}
      />
    </View>
  );
}

/** The bottom "Clear" action: empties the selection and closes the menu. */
function ClearFooter<TValue extends string>(props: MultiSelectMenuProps<TValue> & { inks: Inks }): React.JSX.Element {
  const { clearText, clearDisabled, onClear, close, testId, inks } = props;
  const theme = useUiTheme();
  const ink = {
    color: inks.clear,
    fontFamily: theme.typography.fontFamily,
    fontSize: MULTI_SELECT.clear.fontSize,
    fontWeight: String(MULTI_SELECT.clear.fontWeight) as '400',
  };
  return (
    <View
      style={[
        styles.footer,
        { borderTopColor: theme.palette.divider, paddingHorizontal: theme.spacing(1), paddingVertical: theme.spacing(0.75) },
      ]}
    >
      <Button
        variant="ghost"
        color="neutral"
        size="sm"
        data-testid={testId === undefined ? undefined : `${testId}-clear`}
        disabled={clearDisabled}
        onPress={() => {
          onClear();
          close();
        }}
        style={{ minWidth: 0, paddingHorizontal: theme.spacing(1) }}
      >
        {/* Disabled, the button's own faded label says so. */}
        {clearDisabled ? clearText : <Text style={ink}>{clearText}</Text>}
      </Button>
    </View>
  );
}

type PlaceProps = Pick<MultiSelectMenuProps<string>, 'anchorRef' | 'open' | 'selected' | 'matchAnchorWidth' | 'staysPut'>;

/**
 * The trigger as the menu's anchor. With `staysPut` it answers the box it had
 * before the first pick, since the menu opened or the window last changed
 * width: a pill that names its selection can leave the row as the menu closes,
 * and a menu that followed it would leave the finger over nothing.
 */
function useMenuAnchor(props: PlaceProps): AnchorSource {
  const { anchorRef, open, selected, staysPut } = props;
  const { width } = useWindowDimensions();
  const picks = JSON.stringify([...selected]);
  const start = React.useRef<{ open: boolean; width: number; picks: string; box: AnchorRect | null } | null>(null);
  React.useEffect(() => {
    if (start.current?.open === open && start.current.width === width) return;
    start.current = { open, width, picks, box: null };
  });
  if (!staysPut) return anchorRef;
  return {
    measureInWindow: (done) => {
      const since = start.current;
      const held = since !== null && since.picks !== picks ? since.box : null;
      if (held !== null) return done(held.x, held.y, held.width, held.height);
      const node = anchorRef.current;
      if (node === null) return done(0, 0, 0, 0);
      node.measureInWindow((x, y, boxWidth, height) => {
        if (since !== null) since.box = { x, y, width: boxWidth, height };
        done(x, y, boxWidth, height);
      });
    },
  };
}

/**
 * Where the menu goes and how large it may be: beside the trigger, inside the
 * window, and above the keyboard while the search field has it up.
 */
function useMenuPlace(props: PlaceProps) {
  const { anchorRef, open, matchAnchorWidth } = props;
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const keyboard = useKeyboardOverlap();
  const align = matchAnchorWidth ? 'left' : 'right';
  const panel = useAnchoredPanel({
    open,
    anchor: useMenuAnchor(props),
    anchorOrigin: { vertical: 'bottom', horizontal: align },
    transformOrigin: { vertical: 'top', horizontal: align },
    edgeGap: POPOVER_EDGE_GAP,
  });
  const anchor = useAnchorRect(open && matchAnchorWidth, anchorRef);
  const [height, setHeight] = React.useState(0);
  const bottom = window.height - keyboard.overlap - POPOVER_EDGE_GAP;
  const [, { translateY }] = panel.style.transform as [unknown, { translateY: number }];
  const lift = keyboard.overlap > 0 ? Math.max(0, translateY + height - bottom) : 0;
  const paper = popoverPaper({
    theme,
    window,
    variant: 'default',
    // As wide as the window allows, as the web menu: the popover's own narrower cap is not this menu's.
    maxWidth: window.width,
    room: panel.maxHeight,
    paperStyle: { maxHeight: Math.min(MULTI_SELECT.menuMaxHeight, bottom - POPOVER_EDGE_GAP) },
  });
  const width: ViewStyle = { minWidth: MULTI_SELECT.menuMinWidth, width: anchor?.width };
  return {
    keyboard,
    surface: String(StyleSheet.flatten(paper).backgroundColor),
    style: [...paper, width, panel.style, { top: -lift }],
    onLayout: (event: LayoutChangeEvent): void => {
      setHeight(event.nativeEvent.layout.height);
      panel.onLayout(event);
    },
  };
}

/**
 * What a press outside lands on. A bare `View` and not a `Pressable`: a
 * `Pressable` always carries a `tabindex` on react-native-web, and the `Modal`
 * gives the focus to the first thing that will take it, hidden or not.
 *
 * In a browser it answers the click. That comes after a touch's release, so the
 * backdrop is still there to take it and nothing under the menu is pressed; and
 * react-native-web's responder ignores the mouse after a cancelled touch.
 */
function Backdrop({ testID, onPress }: { testID: string | undefined; onPress: () => void }): React.JSX.Element {
  const press =
    Platform.OS === 'web'
      ? webClick(onPress)
      : { onStartShouldSetResponder: () => true, onResponderRelease: onPress };
  return <View aria-hidden testID={testID} {...press} style={StyleSheet.absoluteFill} />;
}

/**
 * The (optional) search box, the checkbox list, the optional "Options" section
 * and the "Clear" footer, in a layer over everything. The search and the footer
 * stay put; what is between them scrolls. A press outside or Back closes it; a
 * toggle does not.
 */
export function MultiSelectMenu<TValue extends string>(props: MultiSelectMenuProps<TValue>): React.JSX.Element {
  const { anchorRef, open, close, label, showSearch, testId } = props;
  const theme = useUiTheme();
  const place = useMenuPlace(props);
  const inks = menuInks(theme, place.surface);
  const part = (name: string): string | undefined => (testId === undefined ? undefined : `${testId}-${name}`);
  // Back to the trigger on every way out, in a browser: on a device React
  // Native's `focus()` on a view does nothing. The `Modal` returns it to what had
  // it as the menu opened, which with a search field is that field itself. A tick
  // later: its focus trap is still up as this runs and would take it back.
  React.useEffect(() => {
    if (!open) return undefined;
    return () => {
      setTimeout(() => anchorRef.current?.focus(), 0);
    };
  }, [open, anchorRef]);
  return (
    <TopLayer open={open} onClose={close} label={label}>
      <View style={StyleSheet.absoluteFill} onLayout={place.keyboard.onLayout}>
        <Backdrop testID={part('backdrop')} onPress={close} />
        <View testID={part('paper')} onLayout={place.onLayout} style={place.style}>
          {showSearch ? <SearchField {...props} inks={inks} /> : null}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            contentContainerStyle={showSearch ? undefined : { paddingTop: theme.spacing(1) }}
          >
            <Rows {...props} inks={inks} />
          </ScrollView>
          <ClearFooter {...props} inks={inks} />
        </View>
      </View>
    </TopLayer>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: ROW_MIN_HEIGHT },
  // The checkbox's own touch padding taken back: the row is the target.
  box: { margin: -CHECKBOX_PADDING },
  rowText: { flexShrink: 1, flexGrow: 1, minWidth: 0 },
  divider: { height: 1 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', borderTopWidth: 1 },
});
