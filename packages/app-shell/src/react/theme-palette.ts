import { resolveContrast } from '@12-apps/ui/tokens';

import { brandHex, DEFAULT_SURFACES as CORE_SURFACES, readableInk, separateFromBrand } from '../core/brand-palette';

import {
  DEFAULT_THEME_TOKENS as DEFAULT_TOKENS,
  type BrandRole,
  type ModeSurfaces,
  type ModeTokens,
  type PaletteOverride,
  type SemanticTokens,
  type SharedThemeOptions,
  type ThemeMode,
} from './theme-tokens';

/**
 * The palette half of the app's theme, as plain hexes: the host's tokens, the
 * tenant's seed corrected for legibility, and the four meanings kept away from
 * the brand. No MUI and no React Native: `./theme` hands the result to MUI and
 * `./theme.native` to `@12-apps/ui`'s own theme, so a brand reads the same on
 * both.
 */

/**
 * One palette role, from a tenant seed or the platform token.
 *
 * `main` is the seed CORRECTED to a legible tone, and that choice is what makes
 * the guarantee structural rather than a list of call sites. `main` is the token
 * every consumer reaches for — a text colour, a tab's label and indicator, a
 * chip's outline, a filled button — and the components asking for it cannot know
 * whether they are about to paint text or a background. So correcting the token
 * once fixes all of them at the same instant, and no component added later can
 * reintroduce an unreadable price by doing the ordinary thing.
 *
 * The cost is honest and worth naming: a tenant whose brand is a bright lime gets
 * words and outlines in a deeper lime than the swatch they picked. `light` keeps
 * their exact hex, and `declared` carries it to the parts that paint a brand as
 * typed and answer for the contrast with the ink on it: a filled button, a solid
 * box, a pill tab, an avatar. The correction is temporary: it goes when the last
 * component that writes a word in `main` reads the theme's `ink`.
 *
 * Only OVERRIDES are corrected. The platform's own tokens are design decisions
 * already made, and re-deriving them here would quietly restyle every screen from
 * a function nobody thinks of as owning that.
 */
function brandRole(
  seed: string | null | undefined,
  fallback: string,
  surface: string,
  min: number,
): BrandRole {
  const hex = brandHex(seed);
  if (!hex) return { main: fallback };
  const main = readableInk(hex, surface, min);
  return { main, light: hex, declared: { main: hex, inkStated: false, to: { main } } };
}

/** MUI's default semantic hexes, restated so they can be reasoned about. */
const SEMANTIC_ANCHORS = {
  success: '#2e7d32',
  warning: '#ed6c02',
  error: '#d32f2f',
  info: '#0288d1',
} as const;

/**
 * The four meanings — the host's where it stated one, this package's otherwise,
 * and moved out of the brand's way when the brand lands on one.
 *
 * The defaults are MUI's own hexes. Naming them here changes nothing for a
 * platform-coloured app, and that is the point: it makes the invariant explicit
 * and gives `separateFromBrand` something anchored to rotate. Green stays good and
 * red stays stop in every tenant, because none of these is ever computed from the
 * tenant's seed.
 *
 * ## What counts as "the brand" here
 *
 * The EFFECTIVE primary: the tenant's seed when there is one, and otherwise the
 * host's own token. Both are the colour on the buttons a user presses, which is
 * the whole reason a semantic can be confused with it — and reading only the
 * tenant's is a hole the size of every un-white-labelled screen in the product.
 *
 * The failure is the one `separateFromBrand` was written for, so it is worth
 * being concrete. A host whose platform primary is `#D42B1F` sits 4° from this
 * module's own danger anchor `#d32f2f`. Its 'Remover' and its 'Adicionar' come
 * out the same colour on every default-branded screen, the rotation that exists
 * to prevent exactly that never fires, and the only tenants protected are the
 * ones who paid to replace the palette.
 *
 * Only the PRIMARY is guarded against. It is the colour on every button a user
 * actually presses; the secondary appears on far less, and guarding against both
 * would rotate two semantics for a brand whose two colours are merely near each
 * other.
 *
 * ## A semantic the HOST stated is never rotated
 *
 * Same rule as {@link brandRole} applies to `tokens`: a decision already made is
 * not re-derived. A host that says its danger is `#7C2A1C` has looked at its own
 * palette and at its own primary, and a factory second-guessing that would move
 * a colour the designer chose for reasons this module cannot see. Rotation is
 * for the anchors THIS package supplies, which no host has approved.
 */
function semantics(
  brand: string | null | undefined,
  stated: SemanticTokens | undefined,
): {
  success: { main: string };
  warning: { main: string };
  error: { main: string };
  info: { main: string };
} {
  const role = (key: keyof typeof SEMANTIC_ANCHORS): { main: string } => ({
    main: stated?.[key] ?? separateFromBrand(SEMANTIC_ANCHORS[key], brand),
  });
  return {
    success: role('success'),
    warning: role('warning'),
    error: role('error'),
    info: role('info'),
  };
}

/**
 * The hex the legibility correction is measured against.
 *
 * Two options can answer this and they must not disagree, so the fallback chain
 * says which wins: an explicit {@link SharedThemeOptions.surface}, then the ground
 * the host says it PAINTS, then this package's default.
 *
 * Deriving it from `background` is the point of the middle step. Before
 * `background` existed, a host with a tinted page had to state that page twice —
 * once to paint it and once for `surface` — and the two drifting apart has no
 * symptom: the correction still runs, still returns a legible tone, and returns
 * it for a page nobody is looking at. Now the common case needs one statement.
 *
 * `surface` stays, and stays FIRST, because the two are not always the same
 * question. A host may paint its page from something the palette never sees, or
 * read its tenant's text against a card rather than against the page behind it.
 * That is what an explicit value is for.
 */
function readingSurface(
  mode: ThemeMode,
  options: SharedThemeOptions,
  background: ModeSurfaces | undefined,
): string {
  return options.surface?.[mode] ?? background?.default ?? CORE_SURFACES[mode];
}

/** One role pair, as {@link brandRole} resolves it. */
type BrandRoles = {
  primary: BrandRole;
  secondary: BrandRole;
};

/** The two roles a tenant can replace, both corrected against the same surface. */
function brandRoles(
  override: PaletteOverride | null | undefined,
  tokens: ModeTokens,
  surface: string,
  min: number,
): BrandRoles {
  return {
    primary: brandRole(override?.primary, tokens.primary, surface, min),
    secondary: brandRole(override?.secondary, tokens.secondary, surface, min),
  };
}

/**
 * The keys MUI fills in for itself unless the host states them.
 *
 * Both omitted rather than passed as `undefined`, so a host that states neither
 * hands MUI byte-identical options to the ones it got before these keys existed.
 * MUI treats an explicit `undefined` the same way today; not depending on that
 * is what makes this additive rather than a change every consumer inherits.
 */
function statedGrounds(
  background: ModeSurfaces | undefined,
  divider: string | undefined,
): { background?: ModeSurfaces; divider?: string } {
  return {
    ...(background ? { background } : {}),
    ...(divider ? { divider } : {}),
  };
}

/**
 * The palette half, resolved: host tokens or the platform's, the grounds the host
 * paints, its own meanings where it stated any, and the tenant seed corrected
 * against whichever surface applies.
 *
 * Its own function because the theme has two halves and only one of them is this.
 * It is also assembled from four named pieces rather than written out, and that
 * is the complexity ceiling doing its job rather than a style preference: every
 * `?.` and `??` counts, this resolves eight optional inputs, and spelled inline
 * it lands at 12 against a maximum of 10.
 */
export function themePalette(
  mode: ThemeMode,
  options: SharedThemeOptions,
): BrandRoles & {
  mode: ThemeMode;
  success: { main: string };
  warning: { main: string };
  error: { main: string };
  info: { main: string };
  background?: ModeSurfaces;
  divider?: string;
} {
  const tokens = options.tokens?.[mode] ?? DEFAULT_TOKENS[mode];
  const background = options.background?.[mode];
  const { override } = options;

  return {
    mode,
    ...brandRoles(override, tokens, readingSurface(mode, options, background), resolveContrast(options.contrast).text),
    // The EFFECTIVE primary, not just the tenant's — see {@link semantics}.
    ...semantics(override?.primary ?? tokens.primary, options.semantics?.[mode]),
    ...statedGrounds(background, options.divider?.[mode]),
  };
}

/** What the host states for every `@12-apps/ui` component under this theme to read: the contrast, and whether a caption fades. */
export const statedReading = ({ contrast, captionFade }: SharedThemeOptions): Pick<SharedThemeOptions, 'contrast' | 'captionFade'> => ({
  ...(contrast ? { contrast } : {}),
  ...(captionFade === undefined ? {} : { captionFade }),
});
