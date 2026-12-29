// The WORDS the colour rules (`./ui-tokens-colour.mjs`) are read in. Kept apart
// from the checks, as `./ui-tokens-keys.mjs` is, so a name can be argued about
// on its own. What a refusal says is `./ui-tokens-messages.mjs`, and the files
// that may calculate are `./ui-tokens-data-grounds.mjs`: neither is part of the
// measure, so editing them lets no count rise.
//
// The token names below are the frozen names of the solved palette (FUT-9367):
// a brand states `main` + `contrastText`, and the theme solves `ink`, `mark`,
// `outline`, `selectedText`, `selectedMark`, `wash` + `washInk`, `bannerWash` +
// `bannerBorder` from them.

export const COLOUR_RULES = [
  "contrast-math", "contrast-call", "colour-mix", "fixed-ink", "role-ink", "brand-ink-ground", "ground-not-token", "text-opacity", "passed-colour", "no-story",
];

/** The one function of the tokens a file of DATA_GROUNDS calls. */
export const DATA_GROUND_CALL = "inkFor";

export const MATH_CALLS = new Set([
  "getContrastRatio", "contrastRatio", "getLuminance", "exactLuminance", "relativeLuminance", "luminance", "worstRatio", "ratioOf", "holdsAt",
]);
export const CONTRAST_CALLS = new Set([
  "inkFor", "holdContrast", "readableInk", "inkOnWash", "inkOnWashes", "inkOnPrimaryWash", "inkOverWash", "inkOver", "inkOn", "inkOnFill",
  "brandPaint", "stepUntilHeld", "stepInkOver", "firstHeld", "wordInk", "markInk", "contrastText", "getContrastText", "nearestToward",
  "heldSolid", "heldStops",
]);
export const MIX_CALLS = new Set(["alpha", "darken", "lighten", "emphasize", "transparentize", "blend", "mix", "laidOver", "tintStep"]);
/** Token calls that answer with something see-through: a fine ground, never a brand's solid. */
export const GLASS_CALLS = new Set(["sheen", "scrim", "shadowInk", "softSignal"]);

/** The weight of green in a luminance formula: the maths, whatever it is called. */
export const LUMINANCE_WEIGHT = new Set(["0.7152", "0.587"]);

/** A constant or a key that states a contrast floor. */
export const FLOOR_NAME = /contrast|luminance/i;
/** A name that holds a measured ratio; `aspectRatio` is not one. */
export const MEASURE_NAME = /contrast|luminance|\bratio\b/i;

/** The keys, props and names that hold an INK: the colour of words or of a glyph. */
export const INK_KEY = /^(color|ink|caretColor|textColor|labelColor|iconColor|htmlColor|tintColor|placeholderTextColor|textFillColor|WebkitTextFillColor)$|Ink$/;
export const GROUND_KEY = /^(background|backgroundColor|bgcolor|backgroundImage|experimental_backgroundImage)$/;
/** What a look object of this package calls its ground, beside its ink: `{ ground, ink }`, `{ fill, ink }`. */
export const LOOK_GROUND_KEY = /^(ground|fill|surface)$|(Ground|Fill|Background)$/;
/** The props that style the element they are written on, under what it holds. */
export const STYLE_KEY = /^(sx|style|contentContainerStyle)$/;
/** Any prop that hands over a style, `labelStyle` too. */
export const STYLE_PROP = /^(sx|style|\w+Sx|\w+Style)$/;
/** Any key that holds a colour, for what one component passes to another. */
export const PAINT_KEY = /^(color|background|backgroundColor|bgcolor|backgroundImage|fill|stroke|caretColor|boxShadow|textShadow|(border|outline)(Top|Right|Bottom|Left)?Color)$/;
/** A utility class that paints: `text-red-500`, `bg-white`, `border-[#ccc]`. */
export const PAINT_CLASS = /(^|[\s:])(text|bg|border|fill|stroke|from|via|to|ring)-(\w+-\d{2,3}|white|black|primary|secondary|success|warning|error|danger|info|\[(#|rgb|hsl|var))/;

export const FILL_SHADES = new Set(["main", "dark", "light", "hover"]);
/** The shades solved as a fine ground: a brand's `contrastText` was not solved for them. */
export const SOFT_SHADE = /^(wash|bannerWash)$/;
/** The shades that are inks, never what is under one. */
export const INK_SHADE = /^(contrastText|onFill|ink|mark|washInk|selectedText|selectedMark)$/;
/** `danger` is what the native theme calls `error`. */
export const ROLE_NAMES = "primary|secondary|success|warning|error|danger|info|neutral";

/** The MUI elements that paint words or a glyph, and resolve `color="primary"` to that role's `main`. */
export const MUI_INKED = /^(Typography|Link|SvgIcon|Icon|IconButton|Checkbox|Radio|CircularProgress)$/;
/** The same for a `Button`, unless its `variant` fills it. */
export const MUI_BUTTON = /^Button$/;
export const MUI_FILLED = "contained";

/** Keys that make a style object the style of WORDS. */
export const WORD_KEY = /^(color|typography|font|fontSize|fontWeight|fontFamily|fontStyle|lineHeight|letterSpacing|textAlign|textTransform|textDecoration)$/;
export const WORD_TAG = /(^|\.)(Text|RNText|Typography|Heading|Paragraph|Label|FormLabel|InputLabel|ListItemText|span|p|label|small|strong|em|h[1-6]|a|li|td|th)$/;
export const DISABLED = /disabled/i;
/** A constant (`IDLE_OPACITY`) or a member of a metrics table (`M.idle`, `THUMBNAIL.idleOpacity`), not an animated value. */
export const CONSTANT_READ = /^[A-Z][A-Z0-9_]*(\.\w+)*$/;
