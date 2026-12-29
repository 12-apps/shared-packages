/**
 * THE INK OF A DIMMED CONTROL'S WORDS (FUT-8916): one that says "not now" and
 * still answers a tap, so its words are read before it is tapped.
 *
 * It is the theme's own `text.disabled`, kept only where it reads at the
 * theme's `contrast.text` on the paper, and the nearest shade that does where
 * it does not. A control that is really disabled keeps `text.disabled`. No
 * renderer behind it: MUI's theme and `UiTheme` both fit.
 */
import { inkFor, type InkTheme } from './ink-for';

type DimmedTheme = InkTheme & { palette: { text: { disabled: string }; background: { paper: string }; action: { hover: string } } };

/** `hovers` is for words whose own ground turns `action.hover` under a pointer: they read on both. */
export function dimmedInk(theme: DimmedTheme, { hovers = false }: { hovers?: boolean } = {}): string {
  const { action, background, text } = theme.palette;
  const paper = background.paper;
  return inkFor(theme, { ink: text.disabled, on: hovers ? [paper, [paper, action.hover]] : [paper] });
}
