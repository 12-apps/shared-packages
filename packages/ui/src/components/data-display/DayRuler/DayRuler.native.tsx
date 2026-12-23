import * as React from 'react';
import { Platform, Text, useWindowDimensions, View } from 'react-native';

import { handleBlockKey, keyCreateSpan, stepBlock, type BlockKeyContext } from './DayRuler.keyboard';
import { GroupFooter } from './DayRuler.footer.native';
import { DAY_RULER_METRICS as M } from './DayRuler.metrics';
import { Axis, Coverage, RulerRow, type RulerContext } from './DayRuler.parts.native';
import { actionTextStyle, groupTitleStyle, rowStyle, skeletonNameStyle, skeletonTrackStyle, type RulerLook } from './DayRuler.styles.native';
import type { DayRulerProps } from './DayRuler.types.native';
import { abilitiesOf, grouped, reportersOf, scaleOf } from './day-ruler-view';
import { EN_US_RULER_WORDS } from './day-ruler-words.native';
import { useRulerGestures } from './useRulerGestures.native';
import { useAnnouncement } from '../../../platform/announce.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { touchDrags } from '../../../platform/touch-drag';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { useAnnouncer } from '../ScheduleGrid/useAnnouncer';
import { useGridWidth } from '../ScheduleGrid/useGridWidth.native';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

const IS_WEB = Platform.OS === 'web';

/** How the ruler is drawn `across` wide, in px of this device: stacked or not, and how long its tracks are. */
function useRulerLook(across: number): RulerLook {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const factor = fontScale * theme.density.factor;
  const scale = (px: number): number => px * factor;
  const compact = across / factor < M.compactBelow;
  return {
    theme,
    scale,
    compact,
    phone: across / factor < M.phoneBelow,
    trackWidth: compact ? across : across - scale(M.sideColumn + M.gap),
  };
}

function Skeleton({ look, testId }: { look: RulerLook; testId: string }): React.JSX.Element {
  return (
    <>
      {Array.from({ length: M.skeletonRows }, (_, index) => (
        <View key={index} aria-hidden testID={`${testId}-loading`} style={rowStyle(look)}>
          <View style={skeletonNameStyle(look)} />
          <View style={skeletonTrackStyle(look)} />
        </View>
      ))}
    </>
  );
}

/** The groups and their rows, or the host's error, the skeleton, or the host's empty state. */
function RulerBody({ props, ctx }: { props: DayRulerProps; ctx: RulerContext }): React.JSX.Element {
  const { look, scale, testId } = ctx;
  const words = actionTextStyle(look);
  if (props.error) return <>{renderTextChildren(props.error, words)}</>;
  if (props.loading) return <Skeleton look={look} testId={testId} />;
  if (props.rows.length === 0) return <>{renderTextChildren(props.empty, words)}</>;
  return (
    <>
      {grouped(props.rows).map(({ title, rows }, index) => {
        const footer = props.groupFooter?.(title);
        return (
          <View key={`${index}-${title ?? ''}`} role="list" aria-label={title}>
            {title ? (
              // A browser reads the list's own name; a device has no list to name.
              <Text aria-hidden={IS_WEB} style={groupTitleStyle(look)}>
                {title}
              </Text>
            ) : null}
            {rows.map((row) => (
              <RulerRow key={row.id} row={row} ctx={ctx} />
            ))}
            {footer?.length ? (
              <GroupFooter rows={footer} look={look} scale={scale} testId={testId} marked={ctx.labels.footerMarked} />
            ) : null}
          </View>
        );
      })}
    </>
  );
}

/**
 * The native `DayRuler`: one day as an hour ruler per person, who is planned
 * when and who is really on shift.
 *
 * Tap a block to open it, a name to act on the person. The host scrolls it
 * vertically. With `touchDrag` a long press drags, as a mouse does in a
 * browser. The web's keys work in a browser; on a device a screen reader's
 * actions create, move and resize, and each result is said.
 */
export function DayRuler(props: DayRulerProps): React.JSX.Element {
  const { now, loading, coverage, onCreate, onMove, onResize } = props;
  const testId = resolveTestId(props) ?? 'day-ruler';
  const labels = resolveLabels(EN_US_RULER_WORDS, props.labels);
  const { measureProps, width } = useGridWidth();
  const window = useWindowDimensions();
  // A box that never had a width (a tab not opened yet) says nothing about its columns: the window stands in.
  const look = useRulerLook(width || window.width);
  const scale = scaleOf(props);
  const can = abilitiesOf(props);
  const { text: said, say } = useAnnouncer();
  useAnnouncement(said, 'polite');

  const root = React.useRef<View | null>(null);
  const gestures = useRulerGestures({
    root,
    scale,
    handlers: reportersOf(props),
    touchOn: touchDrags(props.touchDrag, window.width) && Object.values(can).some(Boolean),
    has: (blockId) => props.rows.some((row) => row.blocks.some((block) => block.id === blockId)),
    open: (blockId) => props.onBlockClick?.(blockId),
  });
  const { touch } = gestures;
  const cancelDrag = (): void => {
    touch.cancel();
    say(labels.dragCancelled);
  };

  const keys: BlockKeyContext = { scale, can, onMove, onResize, labels, say };
  const ctx: RulerContext = {
    look,
    scale,
    now,
    can,
    labels,
    gestures,
    onBlockClick: props.onBlockClick,
    createOn: (row) => {
      const [start, end] = keyCreateSpan(scale, now, props.createStart?.(row.id));
      onCreate?.(row.id, start, end);
    },
    onBlockKey: (event, block) => handleBlockKey(event, block, keys),
    step: (block, gesture, direction) => stepBlock(block, gesture, direction, keys),
    cancelDrag,
    testId,
  };

  return (
    <View testID={testId} role="region" aria-label={props['aria-label']} aria-busy={loading ? true : undefined}>
      <View {...measureProps} />
      <View
        {...touch.surfaceProps}
        ref={root}
        onAccessibilityEscape={touch.held ? cancelDrag : undefined}
        style={touch.surfaceStyle}
      >
        {coverage?.length ? <Coverage coverage={coverage} label={props.coverageLabel} look={look} scale={scale} testId={testId} /> : null}
        <Axis look={look} scale={scale} testId={testId} />
        <RulerBody props={props} ctx={ctx} />
        {loading ? <VisuallyHidden>{labels.loading}</VisuallyHidden> : null}
      </View>
      <View role="status" aria-live="polite" testID={`${testId}-live`}>
        {said ? <VisuallyHidden>{said}</VisuallyHidden> : null}
      </View>
    </View>
  );
}

(DayRuler as InlineLevel).inlineLevel = false;
