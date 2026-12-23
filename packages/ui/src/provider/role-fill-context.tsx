import * as React from 'react';

import type { RoleFill } from '../tokens/role-fill';

/**
 * The role a `Box` around is filled with, read by `Text` in a role's colour and by `AnimatedIcon`
 * alone (FUT-8028). It is not in the theme, so nothing else a filled Box holds is calculated on it.
 */
const RoleFillContext = React.createContext<RoleFill | null>(null);

export const RoleFillProvider = RoleFillContext.Provider;

/** The fill around, unless a surface with a theme of its own (a gradient Card, a filled Button) lies between. */
export const useRoleFill = (theme: object): RoleFill | null => {
  const fill = React.useContext(RoleFillContext);
  return fill?.theme === theme ? fill : null;
};

/** What lies on a paper or in a bubble of its own stands on no role's fill. */
export const OffRoleFill = ({ children }: { children: React.ReactNode }): React.JSX.Element => <RoleFillProvider value={null}>{children}</RoleFillProvider>;

/** {@link OffRoleFill} for a tooltip's `title`, whose plain string names the trigger and so stays a string. */
export const offRoleFill = (title: React.ReactNode): React.ReactNode => (typeof title === 'object' && title !== null ? <OffRoleFill>{title}</OffRoleFill> : title);
