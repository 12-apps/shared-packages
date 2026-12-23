import { blockTonePaint, type BlockTonePaint } from './schedule-tones.base';
import type { ScheduleBlockTone } from './ScheduleGrid.types';
import { blend } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { tintOf } from '../../../tokens/declared-role';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';
import { STATUS_MARK_SOFT_OPACITY } from '../StatusMark/StatusMark.metrics';

/**
 * A block's paint from the native theme, which has no host-stated grounds: the
 * running shift sits on the package's soft success wash, a raised chip on the paper.
 */
export function nativeBlockPaint(theme: UiTheme, tone: ScheduleBlockTone, dashedPlan = false): BlockTonePaint {
  const { background, success, divider } = theme.palette;
  return blockTonePaint(
    theme,
    tone,
    {
      onduty: () => blend(background.paper, tintOf(success), STATUS_MARK_SOFT_OPACITY),
      raised: () => background.paper,
      raisedEdge: () => resolveFieldEdge(divider, background.paper, theme.contrast.nonText),
      absolutes: () => ABSOLUTE_INK,
    },
    dashedPlan,
  );
}
