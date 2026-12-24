import type { DeclaredRole } from '../../../tokens/declared-role';
import { surfaceAround } from '../../../tokens/page-around';
import type { Ends, HeldStops } from '../../../tokens/pair';
import { onGrounds, solidRole, type SolidTheme, stopsOf } from '../../../tokens/palette-role';

interface CheckedRole {
  main: string;
  dark?: string;
  contrastText: string;
  declared?: DeclaredRole;
}

/**
 * The checked track's fills and their one ink, for both renderers. A flat track on a Box filled with a role is a
 * solid like a Button's, so it takes the same floor there (`solidRole`): no nearer to the Box than the colour as typed.
 */
export const checkedStops = (theme: SolidTheme & { grounds?: readonly string[] }, role: CheckedRole, stops?: readonly string[], ends?: Ends): HeldStops => {
  if (stops || theme.grounds || !surfaceAround(theme)) return stopsOf(onGrounds(theme), stops ?? [role.main], role.contrastText, ends);
  const { main, contrastText } = solidRole(theme, role);
  return { fills: [main], ink: contrastText };
};
