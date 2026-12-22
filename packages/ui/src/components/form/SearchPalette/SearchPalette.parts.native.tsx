import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  chipRowStyle,
  fieldStyle,
  footerEdgeStyle,
  ghostTextStyle,
  iconLeadStyle,
  inputRowStyle,
  messageRowStyle,
  primaryTextStyle,
  quietTextStyle,
  rowStyle,
  trailingTextStyle,
} from './SearchPalette.look.native';
import { LEAD_SIZE, MATCH_WEIGHT, SPINNER_SIZE } from './SearchPalette.metrics';
import { resolveOpts, splitMatch, type PaletteState } from './SearchPalette.state';
import type { SearchPaletteProps, SearchResultLead } from './SearchPalette.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import { webAria, webKeepsFocus, webRole } from '../../../platform/aria';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Avatar } from '../../data-display/Avatar/Avatar.native';
import { Chip } from '../../data-display/Chip/Chip.native';
import { Image } from '../../data-display/Image/Image.native';
import { rowPressWash } from '../../layout/RowButton/RowButton.native';
import { inText } from '../../typography/Text/in-text.native';

/** What every part below reads: the palette's props and its resolved state. */
interface PartProps<T> {
  props: SearchPaletteProps<T>;
  state: PaletteState<T>;
}

/**
 * The completion of the top result, drawn behind the caret: a clear copy of the
 * query pushes it to where the query ends.
 */
function GhostText({ value, ghost }: { value: string; ghost: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View aria-hidden style={[StyleSheet.absoluteFill, styles.ghost]}>
      <RNText numberOfLines={1} ellipsizeMode="clip" style={ghostTextStyle(theme)}>
        <RNText style={styles.clear}>{value}</RNText>
        {ghost}
      </RNText>
    </View>
  );
}

/** The search input row: leading icon, ghost overlay, the field, and a spinner. */
export function PaletteInput<T>({ props, state }: PartProps<T>): React.JSX.Element {
  const theme = useUiTheme();
  const { autoFocus, isLoading } = resolveOpts(props);
  const keys: Record<string, (() => void) | undefined> = {
    ArrowDown: () => state.move(1),
    ArrowUp: () => state.move(-1),
    Escape: () => props.onClose?.(),
  };
  return (
    <View style={inputRowStyle(theme)}>
      <Icon name="Search" size="sm" color={theme.palette.text.secondary} />
      <View style={styles.fill}>
        {state.ghost ? <GhostText value={props.value} ghost={state.ghost} /> : null}
        <TextInput
          value={props.value}
          onChangeText={props.onChange}
          // The return key is heard here alone: react-native-web reports Enter
          // to `onKeyPress` too, and a row must be chosen once.
          onSubmitEditing={state.commit}
          onKeyPress={(event) => {
            const action = keys[event.nativeEvent.key];
            if (!action) return;
            event.preventDefault();
            action();
          }}
          // Enter leaves the caret in the web's field; so does this.
          blurOnSubmit={false}
          returnKeyType="search"
          autoFocus={autoFocus}
          placeholder={props.placeholder}
          placeholderTextColor={theme.palette.text.secondary}
          role="combobox"
          aria-expanded={state.hasQuery}
          aria-label={props.inputAriaLabel}
          {...webAria({ 'aria-autocomplete': 'list' })}
          style={fieldStyle(theme)}
        />
      </View>
      {isLoading ? (
        <ActivityIndicator
          accessibilityLabel={EN_US_UI_LABELS.common.loading}
          color={theme.palette.primary.main}
          size={Platform.OS === 'ios' ? 'small' : SPINNER_SIZE}
        />
      ) : null}
    </View>
  );
}

/** The toggleable filter chips row. */
export function FilterChips<T>({ props }: Pick<PartProps<T>, 'props'>): React.JSX.Element | null {
  const theme = useUiTheme();
  const { filters, activeFilterIds } = resolveOpts(props);
  if (filters.length === 0) return null;
  return (
    <View testID="search-palette-filters" style={chipRowStyle(theme)}>
      {filters.map((chip) => {
        const active = activeFilterIds.includes(chip.id);
        return (
          <Chip
            key={chip.id}
            label={chip.label}
            icon={chip.icon}
            onClick={() => props.onToggleFilter?.(chip.id)}
            color={active ? 'primary' : 'neutral'}
            variant={active ? 'filled' : 'outlined'}
            size="sm"
            tapFloor
            // `aria-pressed` for the browser; a device reads `aria-selected`.
            aria-pressed={active}
            aria-selected={active}
            dataTestId={`search-palette-filter-${chip.id}`}
            style={{ borderRadius: theme.radius.lg }}
          />
        );
      })}
    </View>
  );
}

/** Render the leading visual for a result row. */
function Lead({ lead }: { lead: SearchResultLead }): React.JSX.Element {
  const theme = useUiTheme();
  if (lead.kind === 'image') {
    return <Image src={lead.src} alt={lead.alt ?? ''} width={LEAD_SIZE} height={LEAD_SIZE} radius="sm" />;
  }
  if (lead.kind === 'avatar') {
    // The avatar is a `Pressable` of its own: let the row take the touch.
    return (
      <View aria-hidden={lead.alt ? undefined : true} style={styles.untouchable}>
        <Avatar src={lead.src} alt={lead.alt} fallback={lead.fallback} size="sm" color="neutral" />
      </View>
    );
  }
  return <View style={iconLeadStyle}>{renderTextChildren(lead.node, quietTextStyle(theme, 'body2'))}</View>;
}

/** `text` on one line, the first occurrence of `query` in bold. */
function PrimaryLine({ text, query }: { text: string; query: string }): React.JSX.Element {
  const theme = useUiTheme();
  const parts = splitMatch(text, query);
  return (
    <RNText numberOfLines={1} style={primaryTextStyle(theme)}>
      {parts ? (
        <>
          {parts.before}
          <RNText style={styles.match}>{parts.match}</RNText>
          {parts.after}
        </>
      ) : (
        text
      )}
    </RNText>
  );
}

/** The press surface a result and the footer share. */
function Row(props: {
  active: boolean;
  onPress: () => void;
  testID: string;
  /** A result is an option of the list; the footer is a button. */
  option?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role={props.option ? 'option' : 'button'}
      aria-selected={props.option ? props.active : undefined}
      onPress={props.onPress}
      testID={props.testID}
      {...webKeepsFocus()}
      style={({ pressed }) => [rowStyle(theme, props.active), props.style, rowPressWash(theme, pressed, false, false)]}
    >
      {props.children}
    </Pressable>
  );
}

/** One result row: lead + highlighted primary/secondary + trailing. */
function ResultRow<T>({ props, state, item, index }: PartProps<T> & { item: T; index: number }): React.JSX.Element {
  const theme = useUiTheme();
  const lead = props.getLead?.(item);
  const secondary = props.getSecondary?.(item);
  const trailing = props.getTrailing?.(item);
  return (
    <Row
      option
      active={index === state.activeIndex}
      onPress={() => props.onSelect(item)}
      testID={`search-palette-result-${index}`}
    >
      {lead ? <Lead lead={lead} /> : null}
      <View style={styles.fill}>
        <PrimaryLine text={props.getPrimary(item)} query={state.trimmed} />
        {secondary ? (
          <RNText numberOfLines={1} style={quietTextStyle(theme, 'caption')}>
            {secondary}
          </RNText>
        ) : null}
      </View>
      {trailing != null ? (
        <View style={styles.trailing}>{renderTextChildren(trailing, trailingTextStyle(theme))}</View>
      ) : null}
    </Row>
  );
}

/** The "see all results" footer. */
function SubmitAllFooter<T>({ props, state }: PartProps<T>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Row
      active={state.activeIndex === state.footerIndex}
      onPress={() => props.onSubmitAll?.(state.trimmed)}
      testID="search-palette-submit-all"
      style={footerEdgeStyle(theme)}
    >
      <Icon name="Search" size="sm" color={theme.palette.text.secondary} />
      <RNText numberOfLines={1} style={[primaryTextStyle(theme), styles.fill]}>
        {props.submitAllLabel(state.trimmed)}
      </RNText>
    </Row>
  );
}

/** The results, or the message in their place, and the footer. */
function Results<T>({ props, state }: PartProps<T>): React.JSX.Element {
  const theme = useUiTheme();
  const empty = state.visible.length === 0;
  return (
    <>
      {empty ? null : (
        <View {...webRole('listbox')} testID="search-palette-results">
          {state.visible.map((item, index) => (
            <ResultRow key={props.getKey(item)} props={props} state={state} item={item} index={index} />
          ))}
        </View>
      )}
      {empty && !props.isLoading ? (
        <View testID="search-palette-no-results" style={messageRowStyle(theme)}>
          <RNText style={quietTextStyle(theme, 'body2')}>{props.noResultsLabel}</RNText>
        </View>
      ) : null}
      {state.showFooter ? <SubmitAllFooter props={props} state={state} /> : null}
    </>
  );
}

/**
 * Everything under the chips, scrolling together so the input and the chips
 * stay put. A tap on a row acts at once, with the keyboard still up.
 */
export function PaletteBody<T>({ props, state }: PartProps<T>): React.JSX.Element | null {
  if (!state.hasQuery && !props.emptyQueryContent) return null;
  return (
    <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
      {state.hasQuery ? (
        <Results props={props} state={state} />
      ) : (
        <View testID="search-palette-empty-query">{inText(props.emptyQueryContent)}</View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  ghost: { justifyContent: 'center', overflow: 'hidden', pointerEvents: 'none' },
  clear: { color: 'transparent' },
  match: { fontWeight: MATCH_WEIGHT },
  untouchable: { flexShrink: 0, pointerEvents: 'none' },
  trailing: { flexShrink: 0 },
  scroll: { flexGrow: 0, flexShrink: 1 },
});
