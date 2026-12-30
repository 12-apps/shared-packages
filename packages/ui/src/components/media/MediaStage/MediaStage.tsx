import * as React from 'react';

import { STAGE_TEST_ID } from './MediaStage.metrics';
import { stageStyle } from './MediaStage.styles';
import type { MediaStageProps } from './MediaStage.types';
import { stageAttributes } from './stage-attributes';

/** A black box that fills its parent and crops what is in it: give the parent a size. */
export function MediaStage({ children, ...rest }: MediaStageProps): React.JSX.Element {
  return (
    <div {...stageAttributes(rest, STAGE_TEST_ID)} style={stageStyle}>
      {children}
    </div>
  );
}
