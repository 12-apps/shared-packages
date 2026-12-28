import { Fragment, type JSX } from 'react';

import { partsAfter } from './BreakAfter.base';
import type { BreakAfterProps } from './BreakAfter.types';

/** A text that may break after each `after`. See BreakAfter.md. */
export function BreakAfter({ text, after }: BreakAfterProps): JSX.Element {
  return (
    <>
      {partsAfter(text, after).map((part, index) => (
        <Fragment key={index}>
          {index > 0 ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}
