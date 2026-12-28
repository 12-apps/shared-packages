import * as React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { highlightSegments, type CategoryCheckState, type CategoryRowRef } from './category-tree';
import {
  cellStyle,
  checkboxBarStyle,
  checkboxStyle,
  chevronPictureStyle,
  chevronReach,
  chevronSize,
  chevronStyle,
  controlSize,
  markStyle,
  metaStyle,
  nameStyle,
  radioStyle,
  rowStyle,
  sectionHeadStyle,
  sectionHeadTextStyle,
} from './CategoryRows.look.native';
import { px } from './CategorySelect.look.native';
import { CHECK_MARK, CHEVRON } from './CategorySelect.metrics';
import type { CategorySelectOption } from './CategorySelect.types';
import { GlyphButton } from './GlyphButton.native';
import type { CategorySelectCopy } from '../../../copy';
import { Icon } from '../../../icons/Icon.native';
import { webRole } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The library's chevron fills half its box; the web draws its own across all of 12px. */
const CHEVRON_GLYPH_PX = CHEVRON.iconSize * 1.5;

interface HighlightedNameProps {
  text: string;
  query: string;
  /** Written in the ink of a top row; the others and the headings use the quieter one. */
  top: boolean;
}

/** A label with the search hit marked. */
function HighlightedName({ text, query, top }: HighlightedNameProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <>
      {highlightSegments(text, query).map((segment, index) =>
        segment.match ? (
          <Text key={index} style={markStyle(theme, top)}>
            {segment.text}
          </Text>
        ) : (
          segment.text
        ),
      )}
    </>
  );
}

interface RowControlProps {
  /** Absent where the row cannot be picked: a category acting as a frame. */
  checkState: CategoryCheckState | undefined;
  single: boolean;
}

/** The picture of the row's state; the row itself is the control. */
function RowControl({ checkState, single }: RowControlProps): React.JSX.Element {
  const theme = useUiTheme();
  if (checkState === undefined) return <View style={{ width: controlSize(theme) }} />;
  if (single) return <View style={radioStyle(theme, checkState === 'on')} />;
  return (
    <View style={checkboxStyle(theme, checkState)}>
      {checkState === 'on' ? (
        <Icon name="Check" size={px(theme, CHECK_MARK.iconSize)} color={theme.palette.primary.contrastText} />
      ) : null}
      {checkState === 'partial' ? <View style={checkboxBarStyle(theme)} /> : null}
    </View>
  );
}

/**
 * What a row that is picked says it is. A browser hears the web's own option of
 * a listbox; a device has no such roles, so it hears the control the row draws.
 */
function pickedAs({ checkState, single }: RowControlProps): object {
  if (checkState === undefined) return { role: 'button' };
  const on = checkState === 'on';
  if (Platform.OS === 'web') return { ...webRole('option'), 'aria-selected': on };
  if (single) return { role: 'radio', 'aria-checked': on };
  return { role: 'checkbox', 'aria-checked': checkState === 'partial' ? 'mixed' : on };
}

/** The trailing number: how many leaves are picked below, else the item count. */
function metaText(selectedCount: number, count: number | undefined): string | null {
  if (selectedCount > 0) return String(selectedCount);
  return count === undefined ? null : String(count);
}

interface CategoryTreeRowProps extends RowControlProps {
  option: CategorySelectOption;
  query: string;
  row: CategoryRowRef;
  expanded: boolean;
  sheet: boolean;
  selectedCount: number;
  showCounts: boolean;
  onToggleExpanded: () => void;
  onActivate: () => void;
  dataTestId: string;
  copy: CategorySelectCopy;
}

/**
 * One row of the tree. The chevron is the row's sibling, laid over the room the
 * row keeps for it, so a screen reader stops on both: the chevron only folds,
 * and the row marks, or folds when it is a frame.
 */
export function CategoryTreeRow(props: CategoryTreeRowProps): React.JSX.Element {
  const { option, query, row, expanded, sheet, checkState, single, selectedCount, onActivate, dataTestId, copy } = props;
  const { id, depth, branch } = row;
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const meta = metaText(selectedCount, props.showCounts ? option.count : undefined);
  // react-native-web presses an option on Enter alone; a button, on both keys.
  const spaceKey = webKeyDown((event) => {
    if (event.key !== ' ' || checkState === undefined) return;
    // Or a browser scrolls the list too.
    event.preventDefault();
    if (!event.repeat) onActivate();
  });
  return (
    <View style={cellStyle(theme)}>
      <Pressable
        {...pickedAs({ checkState, single })}
        aria-expanded={branch ? expanded : undefined}
        onPress={onActivate}
        testID={`${dataTestId}-${depth === 0 ? 'category' : 'option'}-${id}`}
        {...handlers}
        {...spaceKey}
        style={({ pressed }) => rowStyle(theme, depth, sheet, { pressed, focused })}
      >
        <View style={{ width: chevronSize(theme) }} />
        <RowControl checkState={checkState} single={single} />
        <Text numberOfLines={1} style={nameStyle(theme, depth === 0)}>
          <HighlightedName text={option.name} query={query} top={depth === 0} />
        </Text>
        {meta === null ? null : <Text style={metaStyle(theme, selectedCount > 0)}>{meta}</Text>}
      </Pressable>
      {branch ? (
        <GlyphButton
          label={expanded ? copy.collapseCategory(option.name) : copy.expandCategory(option.name)}
          onPress={props.onToggleExpanded}
          testID={`${dataTestId}-expand-${id}`}
          style={chevronStyle(theme, depth)}
          hitSlop={chevronReach(theme, sheet)}
          picture={(state) => chevronPictureStyle(theme, state)}
        >
          <View style={{ transform: [{ rotate: expanded ? `${CHEVRON.openRotateDeg}deg` : '0deg' }] }}>
            <Icon name="ChevronRight" size={px(theme, CHEVRON_GLYPH_PX)} color={theme.palette.text.secondary} />
          </View>
        </GlyphButton>
      ) : null}
    </View>
  );
}

/** The category as a heading nobody presses (single-select, leaf-only). */
export function CategorySectionHeading({ option, query }: Pick<CategoryTreeRowProps, 'option' | 'query'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={cellStyle(theme)}>
      <View style={sectionHeadStyle(theme)}>
        <Text style={sectionHeadTextStyle(theme)}>
          <HighlightedName text={option.name} query={query} top={false} />
        </Text>
      </View>
    </View>
  );
}
