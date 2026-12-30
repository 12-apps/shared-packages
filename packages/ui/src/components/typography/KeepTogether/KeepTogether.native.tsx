import * as React from 'react';

import type { InlineLevel } from '../../../platform/inline-level';
import { belowApplies } from '../../layout/Box/box-below';
import { useContainerWidths } from '../../layout/Box/box-container.native';

import { joined } from './KeepTogether.base';
import type { KeepTogetherProps } from './KeepTogether.types.native';

/**
 * The web's `KeepTogether` on a device. A `Text` inside another cannot be told
 * to stay on one line, so the words are joined by characters no line may break
 * at (NATIVE-NOTES.md). With `from`, only while the measured container is that
 * wide; unmeasured, they wrap.
 */
export function KeepTogether({ children, from, container, held = true }: KeepTogetherProps): React.JSX.Element {
  const widths = useContainerWidths();
  const holds = held && (from === undefined || belowApplies({ from, container }, widths));
  if (!holds) return <>{children}</>;
  return <>{React.Children.map(children, (child) => (typeof child === 'string' ? joined(child) : child))}</>;
}

// It draws words with no box round them.
(KeepTogether as InlineLevel).inlineLevel = true;
