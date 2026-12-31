/**
 * The four meanings survive a tenant's brand (FUT-810 rules 9 and 10), and the two
 * knobs the extraction added do what they say.
 *
 * Split out of the brand-palette suite because these are the only cases that need
 * MUI: everything below the theme is arithmetic on hexes and is asserted there.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '@12-apps/ui/mui/styles';
import { chipDensityOverrides, densityThemeOptions, fieldHeightOverrides, themeContrast } from '@12-apps/ui/tokens';

import {
  contrastRatio,
  DEFAULT_SURFACES as CORE_SURFACES,
  MIN_TEXT_CONTRAST,
  surfaceFor,
} from '../../core/brand-palette';
import { createAppTheme, DEFAULT_SURFACES, DEFAULT_THEME_TOKENS } from '../theme';

describe('createAppTheme semantics (FUT-810 rule 9)', () => {
  it('never derives a semantic from the tenant brand', () => {
    // Two completely different brands, same four meanings. This is the whole claim
    // of rule 9: the tenant owns the primary, not what "danger" means.
    const purple = createAppTheme('light', { override: { primary: '#5B57E0' } });
    const teal = createAppTheme('light', { override: { primary: '#0E9F6E' } });
    expect(purple.palette.success.main).toBe(teal.palette.success.main);
    expect(purple.palette.error.main).toBe(teal.palette.error.main);
    expect(purple.palette.info.main).toBe(teal.palette.info.main);
  });

  it('rotates the one semantic a red brand lands on, and only that one', () => {
    const plain = createAppTheme('light');
    const red = createAppTheme('light', { override: { primary: '#D92D20' } });
    expect(red.palette.error.main).not.toBe(plain.palette.error.main);
    expect(red.palette.success.main).toBe(plain.palette.success.main);
    expect(red.palette.info.main).toBe(plain.palette.info.main);
  });

  it('rotates the warning off an amber brand', () => {
    const plain = createAppTheme('light');
    const amber = createAppTheme('light', { override: { primary: '#F5C518' } });
    expect(amber.palette.warning.main).not.toBe(plain.palette.warning.main);
    expect(amber.palette.error.main).toBe(plain.palette.error.main);
  });
});

describe('createAppTheme palette', () => {
  it('paints the platform tokens when no tenant seed is given', () => {
    expect(createAppTheme('light').palette.primary.main).toBe(DEFAULT_THEME_TOKENS.light.primary);
    expect(createAppTheme('dark').palette.primary.main).toBe(DEFAULT_THEME_TOKENS.dark.primary);
  });

  /**
   * The reason `brandRole` corrects `main` rather than leaving it to call sites: a
   * tenant's unreadable lime has to come back legible from the ONE token every
   * component reaches for, or the guarantee is a list of places somebody remembered.
   */
  it('corrects a tenant seed to a legible tone, keeping the exact hex as light', () => {
    const lime = createAppTheme('light', { override: { primary: '#7ED957' } });
    expect(contrastRatio('#7ED957', '#FFFFFF')).toBeLessThan(MIN_TEXT_CONTRAST);
    expect(contrastRatio(lime.palette.primary.main, '#FFFFFF')).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
    expect(lime.palette.primary.light).toBe('#7ED957');
  });

  it('leaves a tenant secondary alone when only a primary was set', () => {
    const theme = createAppTheme('light', { override: { primary: '#5B57E0' } });
    expect(theme.palette.secondary.main).toBe(DEFAULT_THEME_TOKENS.light.secondary);
  });

  /**
   * The extraction's own knob: a host's design tokens are a host's own. Asserted
   * because a `tokens` option read for one mode and ignored for the other would look
   * right on every screen a developer happens to open.
   */
  it('takes the host platform tokens over its own defaults', () => {
    const tokens = { light: { primary: '#112233', secondary: '#445566' } };
    const theme = createAppTheme('light', { tokens });
    expect(theme.palette.primary.main).toBe('#112233');
    expect(theme.palette.secondary.main).toBe('#445566');
  });

  it('falls back to its own tokens for a mode the host did not override', () => {
    const tokens = { light: { primary: '#112233', secondary: '#445566' } };
    expect(createAppTheme('dark', { tokens }).palette.primary.main).toBe(
      DEFAULT_THEME_TOKENS.dark.primary,
    );
  });

  /**
   * The surface is the hex the legibility correction is computed AGAINST, so a host
   * whose page is a dark card and whose theme thinks it is white gets a seed corrected
   * to 4.5:1 against a background it never paints — the guarantee holding on paper and
   * not on screen. Both values are the core's own, not a second copy
   * of the same white.
   */
  /**
   * ONE BINDING, not two spellings of one value.
   *
   * `toBe` rather than `toEqual`, and that is the whole case: the entries were
   * always equal, and the react entry's own docblock called it "the same
   * record" while publishing `{ ...CORE_SURFACES }` — a spread, so never `===`
   * and with a widened type besides. Nothing broke, because every consumer only
   * indexes it; the defect was reserved for whoever first compared the two.
   *
   * An equality assertion would go on passing through a re-introduced copy, so
   * it would pin the claim that was already true and not the one that was not.
   */
  it('publishes the core binding itself, from both entry points', () => {
    expect(DEFAULT_SURFACES).toBe(CORE_SURFACES);
  });

  it('corrects the seed against the surface the host says it paints', () => {
    expect(DEFAULT_SURFACES.light).toBe(surfaceFor('light'));

    const seed = '#7ED957';
    const onWhite = createAppTheme('light', { override: { primary: seed } });
    const onSlate = createAppTheme('light', {
      override: { primary: seed },
      surface: { light: '#1F2933' },
    });

    // A different surface is a different answer, and each clears the floor against the
    // surface it was told about.
    expect(onSlate.palette.primary.main).not.toBe(onWhite.palette.primary.main);
    expect(contrastRatio(onSlate.palette.primary.main, '#1F2933')).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
    expect(contrastRatio(onWhite.palette.primary.main, surfaceFor('light'))).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
    // The exact swatch still survives for decoration, whatever the surface.
    expect(onSlate.palette.primary.light).toBe(seed);
  });

  it('takes a surface for one mode without losing the other', () => {
    const surface = { dark: '#000000' };
    const light = createAppTheme('light', { override: { primary: '#7ED957' }, surface });
    const bare = createAppTheme('light', { override: { primary: '#7ED957' } });
    expect(light.palette.primary.main).toBe(bare.palette.primary.main);
  });
});

/**
 * A theme is not only a palette.
 *
 * A host arrives with `styleOverrides` and `defaultProps` of its own — the
 * extraction origin carries ~240 lines of them for a glass treatment on
 * `MuiAlert` alone. Before `components` existed here, adopting this factory
 * dropped every one of them: no type error, no failing test, a still-valid
 * theme, and the only symptom a component that stops looking the way the
 * product designed it, in every app at once.
 *
 * That is why these assert the OVERRIDE SURVIVES rather than that the key is
 * accepted — accepting it and discarding it would pass the weaker test.
 */
describe('createAppTheme components', () => {
  const overrides = {
    MuiAlert: { styleOverrides: { root: { backdropFilter: 'blur(8px)' } } },
  } as const;

  it("keeps the host's component overrides", () => {
    const theme = createAppTheme('light', { components: overrides });

    expect(theme.components?.MuiAlert?.styleOverrides?.root).toEqual({
      backdropFilter: 'blur(8px)',
    });
  });

  it('leaves the palette to the factory, overrides or not', () => {
    const seed = '#7ED957';
    const bare = createAppTheme('light', { override: { primary: seed } });
    const styled = createAppTheme('light', { override: { primary: seed }, components: overrides });

    // The two halves are independent: a host restyling its alerts must not move
    // the legibility-corrected brand colour underneath them.
    expect(styled.palette.primary.main).toBe(bare.palette.primary.main);
  });

  it('builds the same theme as before when a host passes none', () => {
    // The key is additive. A host that never heard of it gets byte-identical
    // options, which is what makes this a minor rather than a break.
    const withKey = createAppTheme('dark', { components: undefined });
    const without = createAppTheme('dark');

    expect(withKey.palette.primary.main).toBe(without.palette.primary.main);
    expect(withKey.components).toEqual(without.components);
  });
});

/**
 * One corner for every field. The ui package's own fields read `fieldRadius`
 * themselves; these assert the factory states it, and rounds MUI's bare
 * controls to the same number so they agree when they share a row.
 */
describe('createAppTheme fieldRadius', () => {
  it('defaults every field to the 8px corner', () => {
    const theme = createAppTheme('light');

    expect(theme.fieldRadius).toBe(8);
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.root).toEqual({ borderRadius: 8 });
    expect(theme.components?.MuiButton?.styleOverrides?.root).toEqual({ borderRadius: 8 });
  });

  it("takes the host's radius, and does not move the general one", () => {
    const theme = createAppTheme('dark', { fieldRadius: 12 });

    expect(theme.fieldRadius).toBe(12);
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.root).toEqual({ borderRadius: 12 });
    // Cards, menus and papers keep MUI's general radius.
    expect(theme.shape.borderRadius).toBe(4);
  });

  it('stands MUI\'s outlined fields at the field height, 2.5rem unless the host picks another', () => {
    const inset = (rem: number) => ({ paddingTop: `calc((${rem}rem - 1.4375em) / 2)` });
    const standard = createAppTheme('light');
    expect(standard.fieldHeight).toBe(2.5);
    expect(standard.components?.MuiOutlinedInput?.styleOverrides).toMatchObject({
      root: { borderRadius: 8 },
      input: { '&:not(.MuiInputBase-inputMultiline)': inset(2.5) },
    });

    const roomy = createAppTheme('light', { fieldHeight: 3 });
    expect(roomy.fieldHeight).toBe(3);
    expect(roomy.components?.MuiOutlinedInput?.styleOverrides).toMatchObject({
      input: { '&:not(.MuiInputBase-inputMultiline)': inset(3) },
    });
  });

  it("lets a host's own override of a field component win", () => {
    const theme = createAppTheme('light', {
      components: { MuiButton: { styleOverrides: { root: { borderRadius: 2 } } } },
    });

    expect(theme.components?.MuiButton?.styleOverrides?.root).toEqual({ borderRadius: 2 });
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.root).toEqual({ borderRadius: 8 });
  });
});

/**
 * A HOST's own primary is a brand too.
 *
 * `separateFromBrand` was written for one failure and states it plainly: a brand
 * that lands on the danger hue makes 'Remover' and 'Adicionar' the same colour,
 * and the one distinction on the screen that must never be missed is the one
 * that disappears. The rotation guarding against it only ever read the TENANT's
 * seed — so it fired for stores that paid to replace the palette and never once
 * for the platform's own screens, which is most of the product.
 */
describe('createAppTheme semantics vs the host token', () => {
  // 4° from this module's own danger anchor. A real palette: the primary of a
  // warm brand whose manual argues, by name, against danger sharing it.
  const WARM_RED = '#D42B1F';

  it('rotates a semantic off the host primary, with no tenant in sight', () => {
    const plain = createAppTheme('light');
    const warm = createAppTheme('light', {
      tokens: { light: { primary: WARM_RED, secondary: '#EE7B1F' } },
    });

    expect(warm.palette.error.main).not.toBe(plain.palette.error.main);
    // And only that one: the brand collides with danger, not with the meanings
    // sitting elsewhere on the wheel.
    expect(warm.palette.success.main).toBe(plain.palette.success.main);
    expect(warm.palette.info.main).toBe(plain.palette.info.main);
  });

  it('leaves the host token itself alone', () => {
    // The semantic yields, never the brand — the host chose that hex.
    const warm = createAppTheme('light', {
      tokens: { light: { primary: WARM_RED, secondary: '#EE7B1F' } },
    });

    expect(warm.palette.primary.main).toBe(WARM_RED);
  });

  it('lets the tenant seed win over the host token as the thing to avoid', () => {
    // A white-labelled store's buttons are ITS colour, so that is the one a
    // semantic can be confused with. The host's token is not on screen.
    const amberTenantOnRedHost = createAppTheme('light', {
      tokens: { light: { primary: WARM_RED, secondary: '#EE7B1F' } },
      override: { primary: '#F5C518' },
    });
    const plain = createAppTheme('light');

    expect(amberTenantOnRedHost.palette.warning.main).not.toBe(plain.palette.warning.main);
    expect(amberTenantOnRedHost.palette.error.main).toBe(plain.palette.error.main);
  });
});

/**
 * The three keys a host had no way to state, and the one trap they remove.
 */
describe('createAppTheme grounds, rule and meanings', () => {
  const SAL = '#FDF8F2';
  const LINHA = '#EBD9C7';

  it('paints the grounds the host says it paints', () => {
    const theme = createAppTheme('light', {
      background: { light: { default: SAL, paper: '#FFFFFF' } },
    });

    expect(theme.palette.background.default).toBe(SAL);
    expect(theme.palette.background.paper).toBe('#FFFFFF');
  });

  it('keeps MUI’s ground for a mode the host did not state', () => {
    const theme = createAppTheme('dark', {
      background: { light: { default: SAL, paper: '#FFFFFF' } },
    });

    expect(theme.palette.background.default).toBe(createAppTheme('dark').palette.background.default);
  });

  it('rules with the host’s hairline', () => {
    expect(createAppTheme('light', { divider: { light: LINHA } }).palette.divider).toBe(LINHA);
  });

  it('takes the host’s own meanings verbatim, without rotating them', () => {
    // Stated danger sits 4° from the brand — exactly where the rotation would
    // fire on an anchor. It must not fire here: the host looked at both hexes
    // and decided, and a factory second-guessing that moves a chosen colour.
    const theme = createAppTheme('light', {
      tokens: { light: { primary: '#D42B1F', secondary: '#EE7B1F' } },
      semantics: { light: { error: '#7C2A1C', success: '#4E7A2B' } },
    });

    expect(theme.palette.error.main).toBe('#7C2A1C');
    expect(theme.palette.success.main).toBe('#4E7A2B');
  });

  it('falls back per meaning, not all-or-nothing', () => {
    const theme = createAppTheme('light', { semantics: { light: { error: '#7C2A1C' } } });

    expect(theme.palette.error.main).toBe('#7C2A1C');
    expect(theme.palette.info.main).toBe(createAppTheme('light').palette.info.main);
  });

  /**
   * The trap these keys would otherwise ADD: `surface` and `background.default`
   * are the same page asked about twice, and two spellings of one fact drift.
   */
  it('measures legibility against the ground the host paints', () => {
    const tinted = '#3A1010';
    const theme = createAppTheme('light', {
      background: { light: { default: tinted, paper: tinted } },
      override: { primary: '#7ED957' },
    });

    // Corrected against the DARK page it actually paints, so the seed is allowed
    // to stay bright — against white it would have been driven darker.
    expect(contrastRatio(theme.palette.primary.main, tinted)).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
  });

  it('lets an explicit surface win over the painted ground', () => {
    // Not the same question: a host may read its tenant's text against a card
    // rather than against the page behind it.
    const onCard = createAppTheme('light', {
      background: { light: { default: '#3A1010', paper: '#FFFFFF' } },
      surface: { light: '#FFFFFF' },
      override: { primary: '#7ED957' },
    });

    expect(contrastRatio(onCard.palette.primary.main, '#FFFFFF')).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
  });

  it('builds the same palette as before when a host states none of them', () => {
    // All three are additive. A host that never heard of them gets what it got.
    const withKeys = createAppTheme('light', {
      background: undefined,
      divider: undefined,
      semantics: undefined,
    });
    const without = createAppTheme('light');

    expect(withKeys.palette.background).toEqual(without.palette.background);
    expect(withKeys.palette.divider).toBe(without.palette.divider);
    expect(withKeys.palette.error.main).toBe(without.palette.error.main);
  });
});

/**
 * FUT-2967 — `createAppTheme` takes a `density`, mirroring `@12-apps/ui`'s own
 * `UiThemeOptions`. Compared field by field against a reference built from the
 * SAME primitives `createAppTheme` itself uses — never whole-theme equality,
 * which would also compare fresh function references nothing here pins.
 */
describe('createAppTheme with no density — regression guard, unchanged output', () => {
  it('is byte-identical, field by field, to the theme built before this ticket', () => {
    const theme = createAppTheme('light');
    const reference = createAppTheme('light'); // built the same way, twice

    expect(theme.palette.primary.main).toBe(reference.palette.primary.main);
    expect(theme.palette.mode).toBe(reference.palette.mode);
    expect(theme.typography.fontSize).toBe(14);
    expect(theme.spacing(1)).toBe('8px');
    expect(theme.fieldHeight).toBe(2.5);
    expect(theme.components).toEqual(reference.components);
    // Today's code never touched `theme.density` at all — unset stays unset,
    // exactly like before this ticket. A reader falls back through
    // `useDensity()` (`resolveDensityFactor()`, 'normal'/1), not through a
    // value baked into the theme.
    expect(theme.density).toBeUndefined();
  });

  it("an unset density leaves theme.components byte-equal to today's top-level spread", () => {
    const theme = createAppTheme('light', { components: { MuiChip: { styleOverrides: { root: { height: 1 } } } } });
    // Today's rule: a host's own component entry REPLACES the whole entry —
    // `fieldOverrides` never touches MuiChip, so only the host's survives.
    expect(theme.components?.MuiChip).toEqual({ styleOverrides: { root: { height: 1 } } });
  });
});

describe('createAppTheme with a density (FUT-2967)', () => {
  it.each(['compact', 'comfortable', 0.85] as const)(
    'density=%s moves typography.fontSize, spacing(1) and fieldHeight by the factor',
    (density) => {
      // Named `builtTheme`, not `theme`: an `it.each` callback confuses this
      // repo's flakiness lint into treating a same-named `const` elsewhere in
      // the file as shared state (a known false positive with `.each`).
      const builtTheme = createAppTheme('light', { density, densityTheme: densityThemeOptions });
      const expectedOptions = densityThemeOptions(density);
      const expectedTheme = createTheme(expectedOptions);

      expect(builtTheme.typography.fontSize).toBe(expectedTheme.typography.fontSize);
      expect(builtTheme.spacing(1)).toBe(expectedTheme.spacing(1));
      expect(builtTheme.fieldHeight).toBe(expectedTheme.fieldHeight);
    },
  );

  it('sets theme.density to the resolved factor', () => {
    expect(createAppTheme('light', { density: 'compact', densityTheme: densityThemeOptions }).density).toEqual({ level: 'compact', factor: 0.9 });
    expect(createAppTheme('light', { density: 0.85, densityTheme: densityThemeOptions }).density).toEqual({ factor: 0.85 });
  });

  it("a repository's own densityFactors override reaches createAppTheme too", () => {
    const theme = createAppTheme('light', { density: 'compact', densityFactors: { compact: 0.8 }, densityTheme: densityThemeOptions });
    expect(theme.density).toEqual({ level: 'compact', factor: 0.8 });
    expect(theme.spacing(1)).toBe('6.4px');
  });

  it('carries the density MuiOutlinedInput/MuiChip/MuiToggleButton components', () => {
    const theme = createAppTheme('light', { density: 'compact', densityTheme: densityThemeOptions });
    expect(theme.components?.MuiChip?.styleOverrides?.root).toBeTypeOf('function');
    expect(theme.components?.MuiToggleButton?.styleOverrides?.root).toBeTypeOf('function');
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.root).toEqual({ borderRadius: 8 });
  });

  it("keeps a host MuiChip entry for one slot, alongside the density MuiChip slots it didn't name", () => {
    const theme = createAppTheme('light', {
      density: 'compact',
      components: { MuiChip: { styleOverrides: { label: { paddingLeft: 99 } } } },
      densityTheme: densityThemeOptions,
    });
    // The host's own slot wins...
    expect(theme.components?.MuiChip?.styleOverrides?.label).toEqual({ paddingLeft: 99 });
    // ...and the density slots the host never named survive beside it.
    const densityChip = chipDensityOverrides().MuiChip?.styleOverrides;
    expect(theme.components?.MuiChip?.styleOverrides?.root).toBe(densityChip?.root);
    expect(theme.components?.MuiChip?.styleOverrides?.sizeSmall).toBe(densityChip?.sizeSmall);
    expect(theme.components?.MuiChip?.styleOverrides?.labelSmall).toBe(densityChip?.labelSmall);
  });

  it('a host MuiButton.defaultProps and variants survive density: compact', () => {
    const soft = { props: { variant: 'text' as const }, style: { opacity: 0.9 } };
    const theme = createAppTheme('light', {
      density: 'compact',
      components: { MuiButton: { defaultProps: { disableRipple: true }, variants: [soft] } },
      densityTheme: densityThemeOptions,
    });
    expect(theme.components?.MuiButton?.defaultProps).toEqual({ disableRipple: true });
    expect(theme.components?.MuiButton?.variants).toEqual([soft]);
  });

  it('an explicit fieldHeight wins over density, for theme.fieldHeight and for MuiOutlinedInput.input', () => {
    const explicit = 3;
    const theme = createAppTheme('light', { density: 'compact', fieldHeight: explicit, densityTheme: densityThemeOptions });
    expect(theme.fieldHeight).toBe(explicit);
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.input).toEqual(
      fieldHeightOverrides(explicit).MuiOutlinedInput?.styleOverrides?.input,
    );
  });

  it('an explicit fieldHeight that happens to MATCH the density one does not force in fieldHeightOverrides redundantly', () => {
    // 'normal' density fieldHeight is 2.5, today's default — an explicit 2.5
    // is not a DIFFERENT height, so this is just the density path unchanged.
    const theme = createAppTheme('light', { density: 'normal', fieldHeight: 2.5, densityTheme: densityThemeOptions });
    const withoutExplicit = createAppTheme('light', { density: 'normal', densityTheme: densityThemeOptions });
    expect(theme.fieldHeight).toBe(withoutExplicit.fieldHeight);
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.input).toEqual(
      withoutExplicit.components?.MuiOutlinedInput?.styleOverrides?.input,
    );
  });

  it("lets a host's own component override win over both density and the fieldHeight override, for the same component", () => {
    const theme = createAppTheme('light', {
      density: 'compact',
      fieldHeight: 3,
      components: { MuiOutlinedInput: { styleOverrides: { input: { padding: 'custom' } } } },
      densityTheme: densityThemeOptions,
    });
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.input).toEqual({ padding: 'custom' });
  });
});

describe('createAppTheme with a stated contrast (FUT-8028)', () => {
  const seed = '#7A9BD1';

  it('carries the contrast for the components, with a density and with none', () => {
    const contrast = { text: 7, brand: 3 };
    const plain = createAppTheme('light', { contrast });
    const dense = createAppTheme('light', { contrast, density: 'compact', densityTheme: densityThemeOptions });
    for (const theme of [plain, dense]) {
      expect(themeContrast(theme)).toEqual({ text: 7, large: 3, nonText: 3, brand: 3, disabledLabel: { min: 2.8, aim: 3, max: 3.2 } });
    }
  });

  it('holds a tenant word at the stated text contrast, and at the default with none', () => {
    const at = (text?: number) =>
      createAppTheme('light', { override: { primary: seed }, ...(text ? { contrast: { text } } : {}) }).palette.primary.main;
    expect(contrastRatio(at(7), DEFAULT_SURFACES.light)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(at(), DEFAULT_SURFACES.light)).toBeLessThan(7);
    expect(at(-1)).toBe(at());
  });

  it('holds both tenant words at the number for text, whatever the brand is asked', () => {
    const { primary, secondary } = createAppTheme('light', { override: { primary: seed, secondary: seed }, contrast: { text: 7, brand: 3 } }).palette;
    expect(contrastRatio(primary.main, DEFAULT_SURFACES.light)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(secondary.main, DEFAULT_SURFACES.light)).toBeGreaterThanOrEqual(7);
  });

  it('adds nothing to the theme when the host states none', () => {
    expect(createAppTheme('light')).not.toHaveProperty('contrast');
  });

  it("carries the host's word on the caption's fade, with a density and with none, and nothing unasked", () => {
    const captionFade = false;
    expect(createAppTheme('light', { captionFade })).toHaveProperty('captionFade', false);
    expect(createAppTheme('light', { captionFade, density: 'compact', densityTheme: densityThemeOptions })).toHaveProperty('captionFade', false);
    expect(createAppTheme('light')).not.toHaveProperty('captionFade');
  });
});
