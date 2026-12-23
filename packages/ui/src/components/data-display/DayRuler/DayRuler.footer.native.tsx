import * as React from 'react';
import { Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import type { RulerScale } from './DayRuler.keyboard';
import {
  cellsStyle,
  cellTextStyle,
  footerCellStyle,
  footerNoteBoxStyle,
  footerNoteStyle,
  lineLabelStyle,
  lineStyle,
  sideStyle,
  trackColumnStyle,
  trendHeight,
  type RulerLook,
} from './DayRuler.styles.native';
import type { DayRulerFooterCell, DayRulerFooterRow } from './DayRuler.types';
import { hourWords, markedWords, trendPoints, trendWords, type FooterContext } from './day-ruler-view';
import { webData } from '../../../platform/web-data';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

/** A line of the ruler on the tracks' columns: its words, then what it draws. */
export function RulerLine(props: {
  look: RulerLook;
  label?: string;
  hidden?: boolean;
  testId: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const { look, label, hidden, testId, children } = props;
  return (
    <View testID={testId} aria-hidden={hidden} style={lineStyle(look)}>
      {/* Stacked, an empty label takes no line of its own. */}
      {label || !look.compact ? <View style={sideStyle(look)}>{label ? <Text style={lineLabelStyle(look)}>{label}</Text> : null}</View> : null}
      <View style={trackColumnStyle(look)}>{children}</View>
    </View>
  );
}

interface HourFiguresProps {
  look: RulerLook;
  /** What a reader hears for the whole line: a count alone does not say its hour. */
  words: string;
  hours: number;
  children: (index: number) => React.JSX.Element;
}

/** One box per hour, read as one sentence. */
export function HourFigures({ look, words, hours, children }: HourFiguresProps): React.JSX.Element {
  return (
    <>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={cellsStyle(look)}>
        {Array.from({ length: hours }, (_, index) => children(index))}
      </View>
      {words ? <VisuallyHidden>{words}</VisuallyHidden> : null}
    </>
  );
}

/** A line's hours that say something, in words. */
function cellWords(cells: readonly DayRulerFooterCell[], ctx: FooterContext): string {
  return Array.from({ length: ctx.hours }, (_, index) => {
    const cell = cells[index];
    const hour = ctx.from + index;
    if (!cell) return '';
    if (cell.marked) return markedWords(cell, hour, ctx.marked);
    return cell.title ?? (cell.text ? hourWords(hour, cell.text) : '');
  })
    .filter(Boolean)
    .join(', ');
}

/** The web's trend in px, so its line is as thick at every width. */
function Trend({ values, look, ctx }: { values: readonly (number | null)[]; look: RulerLook; ctx: FooterContext }): React.JSX.Element {
  const height = trendHeight(look);
  const points = trendPoints(values, ctx.hours)
    .split(' ')
    .filter(Boolean)
    .map((point) => {
      const [x, y] = point.split(',').map(Number) as [number, number];
      return `${((x * look.trackWidth) / 100).toFixed(2)},${((y * height) / 40).toFixed(2)}`;
    })
    .join(' ');
  return (
    <>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ height }}>
        <Svg width="100%" height="100%">
          <Polyline points={points} fill="none" stroke={look.theme.palette.primary.main} strokeWidth={1.5} />
        </Svg>
      </View>
      <VisuallyHidden>{trendWords(values, ctx)}</VisuallyHidden>
    </>
  );
}

function FooterFigures({ row, look, ctx }: { row: DayRulerFooterRow; look: RulerLook; ctx: FooterContext }): React.JSX.Element {
  if (row.trend) return <Trend values={row.trend} look={look} ctx={ctx} />;
  if (row.note !== undefined) {
    const marked = Boolean(row.marked);
    return (
      <View {...webData(marked ? { marked: '' } : {})} style={footerNoteBoxStyle(look, marked)}>
        <Text style={footerNoteStyle(look, marked)}>{row.note}</Text>
      </View>
    );
  }
  const cells = row.cells ?? [];
  return (
    <HourFigures look={look} words={cellWords(cells, ctx)} hours={ctx.hours}>
      {(index) => {
        const { text, marked = false } = cells[index] ?? { text: '' };
        return (
          <View key={index} {...webData(marked ? { marked: '' } : {})} style={footerCellStyle(look, marked)}>
            {text ? <Text style={cellTextStyle(look, marked)}>{text}</Text> : null}
          </View>
        );
      }}
    </HourFigures>
  );
}

/** A group's lines under its rows: counts per hour, a trend, or a sentence. `marked` is `labels.footerMarked`. */
export function GroupFooter(props: {
  rows: readonly DayRulerFooterRow[];
  look: RulerLook;
  scale: RulerScale;
  testId: string;
  marked: string;
}): React.JSX.Element {
  const { rows, look, scale, testId, marked } = props;
  const ctx: FooterContext = { hours: scale.to - scale.from, from: scale.from, marked };
  return (
    <>
      {rows.map((row) => (
        <RulerLine key={row.id} look={look} label={row.label} testId={`${testId}-footer-${row.id}`}>
          <FooterFigures row={row} look={look} ctx={ctx} />
        </RulerLine>
      ))}
    </>
  );
}
