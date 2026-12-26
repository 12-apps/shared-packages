import * as React from 'react';
import { StyleSheet, Text as RNText, View, type LayoutChangeEvent, type TextStyle } from 'react-native';

import type { ToggleOption } from './ToggleGroup.base';
import { FRAMED_STACK } from './ToggleGroup.framed-variants.native';
import { renderTextChildren } from '../../../platform/text-children';

/** The native `framed` look's labels, and the ruler that holds them at one width. */
const styles = StyleSheet.create({
  framedContent: { flexShrink: 0, maxWidth: '100%', overflow: 'hidden', alignItems: 'center' },
  framedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  framedLabel: { flexShrink: 1, minWidth: 0 },
  // Takes no room and draws nothing; its track is wider than any label, so a row in it has the label's own width.
  ruler: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden', opacity: 0 },
  rulerTrack: { width: 10000, alignItems: 'flex-start' },
});

/** A label and its icon on one line, or the icon above the label when `stacked` (`iconPosition="top"`). */
function LabelRow({ icon, words, labelStyle, onLayout, stacked }: {
  icon: React.ReactNode;
  words: string;
  labelStyle: TextStyle;
  onLayout?: (event: LayoutChangeEvent) => void;
  stacked: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.framedRow, stacked ? FRAMED_STACK.row : null]} onLayout={onLayout}>
      {renderTextChildren(icon, { color: labelStyle.color })}
      <RNText numberOfLines={1} style={[labelStyle, styles.framedLabel, stacked ? FRAMED_STACK.label : null]}>
        {words}
      </RNText>
    </View>
  );
}

/**
 * A `framed` part's label between two spacers that shrink before the label is
 * cut. A control that hugs its parts holds each label at `width`, the widest
 * one's, so the parts are equal.
 */
export function FramedContent({ option, sidePadding, labelStyle, width, stacked }: {
  option: ToggleOption;
  sidePadding: number;
  labelStyle: TextStyle;
  width: number;
  stacked: boolean;
}): React.JSX.Element {
  const spacer = <View style={{ width: sidePadding, flexShrink: 1 }} />;
  return (
    <>
      {spacer}
      <View style={[styles.framedContent, width > 0 ? { width } : null]}>
        <LabelRow icon={option.icon} words={option.label} labelStyle={labelStyle} stacked={stacked} />
      </View>
      {spacer}
    </>
  );
}

/**
 * The ruler's words: the label, drawn the same, that a search for the label does
 * not find. Word joiners have no width; the last one covers a one-letter label.
 */
const unsearchable = (label: string): string => `${label.replace(/([A-Za-z0-9])(?=[A-Za-z0-9])/g, '$1\u2060')}\u2060`;

/**
 * Every label once more, unseen and out of a screen reader's reach, where
 * nothing limits it. It stays listening, so whatever changes a label's own size
 * is taken: new words, a new type size, a font that arrives late, a control
 * shown after being mounted hidden.
 */
export function LabelRuler({ options, labelStyle, report, testID, stacked }: {
  options: readonly ToggleOption[];
  labelStyle: TextStyle;
  report: (value: string, width: number) => void;
  testID: string;
  stacked: boolean;
}): React.JSX.Element {
  return (
    <View testID={testID} style={styles.ruler} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      <View style={styles.rulerTrack}>
        {options.map((option) => (
          <LabelRow
            key={option.value}
            icon={option.icon}
            words={unsearchable(option.label)}
            labelStyle={labelStyle}
            stacked={stacked}
            onLayout={(event) => report(option.value, event.nativeEvent.layout.width)}
          />
        ))}
      </View>
    </View>
  );
}

/**
 * The width a `framed` control that hugs its parts holds every label at: the
 * widest of the options drawn, a point over so a rounded-down measure cuts
 * nothing. A width of 0 is a label not laid out (hidden), never a measure: the
 * last good one stays.
 */
export function useWidestLabel(options: readonly ToggleOption[]): {
  widest: number;
  report: (value: string, width: number) => void;
} {
  const [widths, setWidths] = React.useState<Readonly<Record<string, number>>>({});
  const report = React.useCallback((value: string, width: number) => {
    if (width > 0) setWidths((known) => (known[value] === width ? known : { ...known, [value]: width }));
  }, []);
  const measured = options.flatMap((option) => widths[option.value] ?? []);
  return { widest: measured.length > 0 ? Math.ceil(Math.max(...measured)) + 1 : 0, report };
}
