import * as React from 'react';

import { linkKey } from './navigation-context';
import { useMove, type Move } from './useMove.native';

interface MoveIntoProps {
  /** Every address the move is given is outside the app. */
  external: boolean;
  /** Where the move is put, for a press to read. */
  into: React.Ref<Move>;
}

function BoundMove({ external, into }: MoveIntoProps): null {
  const move = useMove({ external });
  React.useImperativeHandle(into, () => move);
  return null;
}

/**
 * `useMove` for a part that holds state of its own (an open body, an open
 * menu). It draws nothing and calls the navigator's hooks in the part's place,
 * so when `external` changes this piece is replaced and the part is not.
 * Internal to the native pieces: not exported.
 */
export function MoveInto(props: MoveIntoProps): React.JSX.Element {
  return <BoundMove key={linkKey(props.external)} {...props} />;
}
