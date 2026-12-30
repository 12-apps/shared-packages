/** A brand whose hover is not its `dark` step: what the theme states when the dark ink took the white one's place (FUT-8028). */
export const HOVERED = { main: '#3b82f6', light: '#628ff8', dark: '#010203', hover: '#a1b2c3', contrastText: '#000000' };

/** Whether styles paint the hover the theme states, and nowhere the `dark` step that ink may not read on. */
export const paintsHover = (styles: unknown): [boolean, boolean] => {
  const text = JSON.stringify(styles);
  return [text.includes(HOVERED.hover), text.includes(HOVERED.dark)];
};
