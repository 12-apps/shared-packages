// What a refusal of the ui-tokens gate tells the reader to do. Not a scanner
// file: rewording a line lets no count rise.

/** One line per rule: which token to read instead. */
export const COLOUR_MESSAGES = {
  "contrast-math":
    "a ratio, a luminance or a contrast floor is the theme's: read the solved token (`palette.<role>.ink`, `mark`, `outline`), or declare the floor in `theme.contrast`",
  "contrast-call":
    "the theme already solved this ink: read `palette.<role>.ink` (a word), `mark` (an icon), `washInk` (on `wash`), `selectedText` / `selectedMark` (on `action.selected`); " +
    "only a file in DATA_GROUNDS (scripts/lib/ui-tokens-data-grounds.mjs) may ask, and only `inkFor`",
  "colour-mix":
    "do not mix a colour in a component: read `palette.<role>.wash`, `bannerWash`, `hover`, or `palette.scrim` / `shadow` / `shadowTint` / `scrimTint`",
  "fixed-ink":
    "an ink is never black, white or a literal: read `palette.text.*`, `palette.<role>.ink`, or `contrastText` on that role's own `main`; over a photo, `onMedia(theme)`",
  "role-ink":
    "a role's `main`, `dark` and `light` are fills: a word reads `palette.<role>.ink`, a status role's too, and an icon or a line `mark`; `contrastText` only beside that role's own fill in the same style",
  "brand-ink-ground":
    "`contrastText` is solved for that role's solid fill only: on a wash read `washInk`, on the page or a card `ink`, on a band the band's own `text`. " +
    "When a state chooses the colours, write the SAME condition on both (`bgcolor: on ? main : wash, color: on ? contrastText : washInk`), or one style per state (`...(on ? { … } : { … })`)",
  "ground-not-token":
    "a background is a token: read `palette.background.*`, `action.*`, `palette.<role>.main`, `wash`, `bannerWash`, or the bands `band` / `shelf`",
  "text-opacity":
    "opacity on words lowers their contrast: read `palette.text.secondary`, or `muted` on a band (only the disabled state may fade)",
  "passed-colour":
    "do not pass a colour in `sx`, `className` or `style` to a `@12-apps/ui` component: use its `color` / `variant` prop, or add the variant to the component",
  "no-story":
    "an exported component that draws needs a story that names it, or the painted contrast check never sees it",
};

/** The same for the size rules. */
export const SIZE_ADVICE =
  `write the value through the theme (rem(theme, px) / sxRem / ` +
  `rem(theme, theme.breakpoints.values.x) / a palette role; see packages/ui/components-guidelines.md "Density"). ` +
  `An object meant for sx can be named \`…Sx\` or typed SxProps so its spacing units are recognised`;
