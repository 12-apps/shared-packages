import type { Paint } from './Button.native';
import { controlHere } from '../../../tokens/control-here';
import type { UiTheme } from '../../../tokens/theme';

/** A see-through variant on a `gradient` Card, as on the web: its label, its line and its washes, held on the Card. */
export function onCard(theme: UiTheme, own: Paint): Paint {
  const { backgroundColor, borderColor } = own.container;
  const held = controlHere(theme, {
    ink: own.label.color as string,
    edge: borderColor as string | undefined,
    rest: backgroundColor === 'transparent' ? undefined : (backgroundColor as string),
    lit: own.pressed.backgroundColor as string,
  });
  if (!held) return own;
  const line = borderColor === undefined ? null : { borderColor: held.edge };
  return {
    container: { ...own.container, backgroundColor: held.rest, ...line },
    pressed: { ...own.pressed, backgroundColor: held.lit, ...line },
    label: { color: held.ink },
  };
}
