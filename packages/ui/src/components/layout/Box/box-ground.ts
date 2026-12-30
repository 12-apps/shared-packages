import * as React from 'react';

import type { BoxBaseProps } from './Box.base';

/** The props a ground is stated with. Read by presence, so `bg={on ? 'primary' : undefined}` states one while it is off. */
const GROUNDS = ['bg', 'tint', 'style'] as const satisfies readonly (keyof BoxBaseProps | 'style')[];

const statesGround = (props: object): boolean => GROUNDS.some((key) => key in props);

/**
 * Whether a Box hands its content a theme of its own. A Box that states no ground adds nothing to the tree: most only
 * arrange their children, and a provider each is a unit of work for React with nothing to say (FUT-9368).
 *
 * A provider that came and went would mount the children anew, so the answer is settled at the first render, from the
 * props the Box is WRITTEN with, and never goes back to no. It turns to yes later in one case only: a fill that arrives
 * by a prop the Box did not have before (`{...(on && { bg: 'primary' })}`). Write that one `bg={on ? 'primary' : undefined}`.
 */
export function useCarriesGround(props: object, changesTheme: boolean): boolean {
  const [carries, setCarries] = React.useState(() => statesGround(props) || changesTheme);
  if (changesTheme && !carries) setCarries(true);
  return carries || changesTheme;
}
