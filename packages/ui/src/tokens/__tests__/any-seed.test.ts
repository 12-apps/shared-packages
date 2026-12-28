import { ANY_SEED, heldForAnySeed, type Drawn, type Setting } from './any-seed';
import { laidOver } from '../hold-contrast';
import { inkFor } from '../ink-for';
import { augmentColor, paletteRole, roleAsText } from '../palette-role';

/** What the theme of a setting washes a pressed row with. */
const WASH = { light: ['#000000', 'rgba(0, 0, 0, 0.04)', 0.04], dark: ['#ffffff', 'rgba(255, 255, 255, 0.08)', 0.08] } as const;

const standing = ({ mode, page, paper, contrast }: Setting) => {
  const [colour, hover, share] = WASH[mode];
  const flat = [page, paper];
  return {
    theme: { palette: { background: { default: page, paper }, action: { hover } }, contrast },
    flat,
    washed: [...flat, ...flat.map((ground) => laidOver(ground, colour, share))],
  };
};

heldForAnySeed('an ink', (seed, setting) => {
  const { theme, flat, washed } = standing(setting);
  return [
    { what: 'a word', ink: inkFor(theme, { ink: seed }), on: flat, typed: seed },
    { what: 'an icon', ink: inkFor(theme, { ink: seed, as: 'nonText' }), on: flat, as: 'nonText', typed: seed },
    { what: 'a role as text', ink: roleAsText(theme, augmentColor(seed)), on: washed, typed: seed },
  ];
});

/** What is drawn on a role's fill, or in its colour as a word, whatever that fill is. A role takes milliseconds: four hundred of the thousand. */
heldForAnySeed(
  'a calculated role',
  (seed, setting): Drawn[] => {
    const { theme, flat, washed } = standing(setting);
    const role = paletteRole(seed, setting.contrast, setting.page, setting.paper, 'host');
    return [
      { what: 'its label at rest', ink: role.contrastText, on: [role.main] },
      { what: 'its label hovered', ink: role.contrastText, on: [role.hover ?? ''] },
      { what: 'its fill as a word', ink: inkFor(theme, { ink: role.main }), on: flat, typed: role.main },
      { what: 'the role as text', ink: roleAsText(theme, role), on: washed, typed: role.main },
    ];
  },
  ANY_SEED.slice(0, 400),
);
