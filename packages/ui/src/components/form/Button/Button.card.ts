import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { controlHere } from '../../../tokens/control-here';
import type { ButtonLook } from '../../../tokens/page-around';

/** The variants that let what lies under them through. */
const SEE_THROUGH = new Set<string | undefined>(['outline', 'ghost', 'text', 'glass']);

/** A see-through variant on a `gradient` Card: its label, its line and its washes, held on the Card. Itself anywhere else. */
export const buttonOnCard = (theme: Theme, own: CSSObject, { variant, edge }: ButtonLook): CSSObject => {
  if (!SEE_THROUGH.has(variant)) return own;
  const hover = own['&:hover'] as CSSObject & { backgroundColor: string };
  const rest = own.backgroundColor === 'transparent' ? undefined : (own.backgroundColor as string);
  const held = controlHere(theme, { ink: own.color as string, edge, rest, lit: hover.backgroundColor });
  if (!held) return own;
  const line = own.border !== undefined && own.border !== 'none' && { borderColor: held.edge };
  const lit = { backgroundColor: held.lit, color: held.ink };
  return {
    ...own,
    backgroundColor: held.rest,
    color: held.ink,
    ...line,
    '&:hover': { ...hover, ...lit, ...line },
    ...(own['&.active'] !== undefined && { '&.active': lit }),
  };
};
