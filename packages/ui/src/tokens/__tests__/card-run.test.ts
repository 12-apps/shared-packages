import { insideCard } from '../../components/layout/Card/Card.helpers';
import { brandRun, type BrandRun } from '../brand-ramp';
import { controlHere } from '../control-here';
import { paintedOver } from '../hold-contrast';
import { createUiTheme, type UiTheme } from '../theme';
import { ANY_SEED, type Drawn, heldForAnySeed, type Setting } from './any-seed';

/** Each seed runs into one far from it on the list. */
const partnerOf = new Map(ANY_SEED.map((seed, i) => [seed, ANY_SEED[(i + 501) % ANY_SEED.length] as string]));

const themeOf = (primary: string, { mode, page, paper, contrast }: Setting): UiTheme =>
  createUiTheme({ mode, contrast: { ...contrast, brand: contrast.text }, palette: { primary, secondary: partnerOf.get(primary), background: { default: page, paper } } });

const ofTwo = (theme: UiTheme): BrandRun => brandRun(theme, theme.palette.primary, theme.palette.secondary);
const ofOne = (theme: UiTheme): BrandRun => brandRun(theme, theme.palette.primary);

heldForAnySeed('the words of a gradient Card, on all of its run (FUT-8193)', (seed, setting) =>
  [ofTwo, ofOne].map((runOf): Drawn => {
    const { ink, shows = [] } = runOf(themeOf(seed, setting));
    return { what: `the ink of a run of ${runOf === ofTwo ? 'two' : 'one'}`, ink, on: shows };
  }));

heldForAnySeed('a see-through Button on a gradient Card, at rest and pressed (FUT-8193)', (seed, setting) => {
  const theme = themeOf(seed, setting);
  const { inside } = insideCard(theme, { veil: true, fill: true }, ofTwo);
  const { shows = [] } = ofTwo(theme);
  return (['primary', 'danger'] as const).flatMap((role) => {
    const { main } = theme.palette[role];
    const { ink, edge, rest, lit } = controlHere(inside, { ink: main, rest: 'rgba(255, 255, 255, 0.1)', lit: `${main}14` }) ?? { ink: main, edge: main, rest: main, lit: main };
    const on = [...paintedOver([rest], shows), ...paintedOver([lit], shows)];
    return [{ what: `the ${role} label`, ink, on }, { what: `the ${role} line`, ink: edge, on, as: 'nonText' as const }];
  });
}, ANY_SEED.slice(0, 200));
