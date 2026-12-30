import * as React from 'react';
import { View } from 'react-native';

import { STAGE_TEST_ID } from './MediaStage.metrics';
import type { MediaStageProps } from './MediaStage.types.native';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';
import { MEDIA_GROUND } from '../../../tokens/media-ground';

/** A black box that fills its parent and crops what is in it: give the parent a size. */
export function MediaStage({ children, ...ids }: MediaStageProps): React.JSX.Element {
  return (
    <View testID={resolveTestId(ids, STAGE_TEST_ID)} style={{ width: '100%', height: '100%', overflow: 'hidden', backgroundColor: MEDIA_GROUND }}>
      {children}
    </View>
  );
}

(MediaStage as InlineLevel).inlineLevel = false;
