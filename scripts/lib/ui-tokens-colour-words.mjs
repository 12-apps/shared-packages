// The WORDS the colour rules (`./ui-tokens-colour.mjs`) are read in, and what
// each refusal tells the reader to do. Kept apart from the checks, as
// `./ui-tokens-keys.mjs` is, so a name can be argued about on its own.
//
// The token names below are the frozen names of the solved palette (FUT-9367):
// a brand states `main` + `contrastText`, and the theme solves `ink`, `mark`,
// `outline`, `selectedText`, `selectedMark`, `wash` + `washInk`, `bannerWash` +
// `bannerBorder` from them.

/** One line per rule: which token to read instead. */
export const COLOUR_MESSAGES = {
  "contrast-math":
    "a ratio, a luminance or a contrast floor is the theme's: read the solved token (`palette.<role>.ink`, `mark`, `outline`), or declare the floor in `theme.contrast`",
  "contrast-call":
    "the theme already solved this ink: read `palette.<role>.ink` (a word), `mark` (an icon), `washInk` (on `wash`), `selectedText` / `selectedMark` (on `action.selected`); " +
    "only a file in DATA_GROUNDS (scripts/lib/ui-tokens-colour-words.mjs) may ask, and only `inkFor`",
  "colour-mix":
    "do not mix a colour in a component: read `palette.<role>.wash`, `bannerWash`, `hover`, or `palette.scrim` / `shadow` / `shadowTint` / `scrimTint`",
  "fixed-ink":
    "an ink is never black, white or a literal: read `palette.text.*`, `palette.<role>.ink`, or `contrastText` on that role's own `main`; over a photo, `onMedia(theme)`",
  "role-ink":
    "a role's `main`, `dark` and `light` are fills: a brand word reads `palette.<role>.ink`, an icon or a line `mark`; `contrastText` only beside that role's own fill in the same style",
  "brand-ink-ground":
    "`contrastText` is solved for that role's solid fill only: on a wash read `washInk`, on the page or a card `ink`, on a band the band's own `text`",
  "ground-not-token":
    "a background is a token: read `palette.background.*`, `action.*`, `palette.<role>.main`, `wash`, `bannerWash`, or the bands `band` / `shelf`",
  "text-opacity":
    "opacity on words lowers their contrast: read `palette.text.secondary`, or `muted` on a band (only the disabled state may fade)",
  "passed-colour":
    "do not pass a colour in `sx`, `className` or `style` to a `@12-apps/ui` component: use its `color` / `variant` prop, or add the variant to the component",
  "no-story":
    "an exported component that draws needs a story that names it, or the painted contrast check never sees it",
};

export const COLOUR_RULES = Object.keys(COLOUR_MESSAGES);

/**
 * THE CLOSED LIST: grounds the theme cannot know before it paints. A file here
 * may call `inkFor`, and nothing else of the calculation. A new entry is a
 * change to this check, reviewed as one; a colour the theme states never is.
 */
export const DATA_GROUNDS = {
  "packages/ui/src/components/data-display/Carousel/Carousel.paint.native.ts": "a photo under the controls",
  "packages/ui/src/components/data-display/Lightbox/Lightbox.paint.native.ts": "a photo under the controls",
  "packages/ui/src/components/data-display/HeatMap/heat-map-colors.ts": "a cell coloured by its value",
  "packages/ui/src/components/data-display/ShareBar/ShareBar.tsx": "a segment in the colour its data carries",
  "packages/ui/src/components/data-display/ShareBar/ShareBar.native.tsx": "a segment in the colour its data carries",
  "packages/ui/src/components/data-display/TimingDiagram/TimingDiagram.views.tsx": "a bar in the colour its phase carries",
  "packages/ui/src/components/data-display/TimingDiagram/TimingDiagram.views.native.tsx": "a bar in the colour its phase carries",
  "packages/ui/src/components/navigation/AppHeader/AppHeader.brand.tsx": "a mark in the seed colour its owner typed",
  "packages/ui/src/components/navigation/AppHeader/AppHeader.brand.native.tsx": "a mark in the seed colour its owner typed",
};
/** The one function of the tokens a file of {@link DATA_GROUNDS} calls. */
export const DATA_GROUND_CALL = "inkFor";

export const MATH_CALLS = new Set([
  "getContrastRatio", "contrastRatio", "getLuminance", "exactLuminance", "relativeLuminance", "luminance", "worstRatio", "ratioOf", "holdsAt",
]);
export const CONTRAST_CALLS = new Set([
  "inkFor", "holdContrast", "readableInk", "inkOnWash", "inkOnWashes", "inkOnPrimaryWash", "inkOverWash", "inkOver", "inkOn", "inkOnFill",
  "brandPaint", "stepUntilHeld", "stepInkOver", "firstHeld", "wordInk", "markInk", "contrastText", "getContrastText", "nearestToward",
  "heldSolid", "heldStops",
]);
export const MIX_CALLS = new Set(["alpha", "darken", "lighten", "emphasize", "blend", "mix", "laidOver", "tintStep"]);
/** Token calls that answer with something see-through: a fine ground, never a brand's solid. */
export const GLASS_CALLS = new Set(["sheen", "scrim", "shadowInk", "softSignal"]);

/** A constant or a key that states a contrast floor. */
export const FLOOR_NAME = /contrast|luminance/i;
/** A name that holds a measured ratio; `aspectRatio` is not one. */
export const MEASURE_NAME = /contrast|luminance|\bratio\b/i;

/** The keys, props and names that hold an INK: the colour of words or of a glyph. */
export const INK_KEY = /^(color|ink|caretColor|textColor|labelColor|iconColor|tintColor|placeholderTextColor|textFillColor|WebkitTextFillColor)$|Ink$/;
export const GROUND_KEY = /^(background|backgroundColor|bgcolor|backgroundImage|experimental_backgroundImage)$/;
/** Any key that holds a colour, for what one component passes to another. */
export const PAINT_KEY = /^(color|background|backgroundColor|bgcolor|backgroundImage|fill|stroke|caretColor|boxShadow|textShadow|(border|outline)(Top|Right|Bottom|Left)?Color)$/;
/** A utility class that paints: `text-red-500`, `bg-white`, `border-[#ccc]`. */
export const PAINT_CLASS = /(^|[\s:])(text|bg|border|fill|stroke|from|via|to|ring)-(\w+-\d{2,3}|white|black|primary|secondary|success|warning|error|info|\[(#|rgb|hsl|var))/;

export const FILL_SHADES = new Set(["main", "dark", "light", "hover"]);
export const ROLE_NAMES = "primary|secondary|success|warning|error|info|neutral";
/** The status roles, whose solved `main` IS the word's ink (FUT-9367); a brand's is not. */
export const STATUS_ROLE = /(^|\.)(success|warning|error|info)$/;

/** Keys that make a style object the style of WORDS. */
export const WORD_KEY = /^(color|typography|font|fontSize|fontWeight|fontFamily|fontStyle|lineHeight|letterSpacing|textAlign|textTransform|textDecoration)$/;
export const WORD_TAG = /(^|\.)(Text|RNText|Typography|Heading|Paragraph|Label|FormLabel|InputLabel|ListItemText|span|p|label|small|strong|em|h[1-6]|a|li|td|th)$/;
export const DISABLED = /disabled/i;
/** A constant (`IDLE_OPACITY`) or a member of a metrics table (`M.idle`, `THUMBNAIL.idleOpacity`), not an animated value. */
export const CONSTANT_READ = /^[A-Z][A-Z0-9_]*(\.\w+)*$/;
