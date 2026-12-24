import { blockTonePaint, type BlockTonePaint } from './schedule-tones.base';
import type { ScheduleBlockTone } from './ScheduleGrid.types';
import { blend } from '../../../tokens/color';
import { paperEdge } from '../../../tokens/field-edge.core';
import { tintOf } from '../../../tokens/declared-role';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { pageAround } from '../../../tokens/page-around';
import type { UiTheme } from '../../../tokens/theme';
import { STATUS_MARK_SOFT_OPACITY } from '../StatusMark/StatusMark.metrics';

/**
 * A block's paint from the native theme, which has no host-stated grounds: the
 * running shift sits on the package's soft success wash, a raised chip on the paper.
 */
export function nativeBlockPaint(theme: UiTheme, tone: ScheduleBlockTone, dashedPlan = false): BlockTonePaint {
  // The two opaque grounds are the page's own, whatever the grid stands on.
  const page = pageAround(theme) ?? theme;
  const { background, success } = page.palette;
  return blockTonePaint(
    theme,
    tone,
    {
      onduty: () => blend(background.paper, tintOf(success), STATUS_MARK_SOFT_OPACITY),
      raised: () => background.paper,
      raisedEdge: () => paperEdge(page, page.contrast.nonText),
      absolutes: () => ABSOLUTE_INK,
    },
    dashedPlan,
  );
}
