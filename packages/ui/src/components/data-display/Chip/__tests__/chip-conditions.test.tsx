/** What each condition of a chip's helpers, colours and web styles decides, read with no page drawn (FUT-8232). */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it, vi } from 'vitest';

import { chipKeyAction, deletesFromRoot } from '../Chip.helpers';
import { type ChipLook, chipColours } from '../Chip.paint';
import { chipStyles, makeKeyDownHandler } from '../Chip.styles';
import { avatarPaint } from '../../Avatar/Avatar.paint';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { isTranslucent } from '../../../../tokens/hold-contrast';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

type Layer = Record<string, unknown>;
type Args = Parameters<typeof chipStyles>[0];

const light = createUiTheme({ mode: 'light' });
const act = (): void => undefined;
/** The layers of a chip's `sx`, each read off `theme`: its look first, then what its props add. */
/** The theme a page mounts for `ui`: the one a chip's `sx` is handed. */
const mounted = (ui: UiTheme): Theme => createTheme(muiThemeOptionsFrom(ui));
const layers = (args: Args, theme: Theme = mounted(light)): Layer[] =>
  (chipStyles(args) as unknown[]).filter(Boolean).map((layer) => (typeof layer === 'function' ? (layer as (t: Theme) => Layer)(theme) : (layer as Layer)));
const lookOf = (args: Args, theme?: Theme): Layer => layers(args, theme)[0] ?? {};
const FOCUS = '&.Mui-focusVisible';
const outlinedPrimary: ChipLook = { variant: 'outlined', color: 'primary' };

describe('what a key means on a chip', () => {
  it.each(['Delete', 'Backspace'])('%s removes a deletable chip that has an onDelete, and no other', (key) => {
    expect(chipKeyAction(key, { deletable: true, onDelete: act })).toBe('delete');
    expect(chipKeyAction(key, { onDelete: act })).toBeNull();
    expect(chipKeyAction(key, { deletable: true })).toBeNull();
    expect(chipKeyAction(key, { deletable: true, onDelete: act, disabled: true })).toBeNull();
  });

  it.each(['Enter', ' '])('"%s" activates a chip with an onClick or one of a selectable set, and no other', (key) => {
    expect(chipKeyAction(key, { onClick: act })).toBe('activate');
    expect(chipKeyAction(key, { selectable: true })).toBe('activate');
    expect(chipKeyAction(key, {})).toBeNull();
    expect(chipKeyAction(key, { onClick: act, disabled: true })).toBeNull();
  });

  it('runs the removal for Delete and the click for Enter, each once and alone', () => {
    const onClick = vi.fn();
    const onDelete = vi.fn();
    const press = (key: string): void => makeKeyDownHandler({ deletable: true, onClick, onDelete })({ key, preventDefault: act } as unknown as Parameters<ReturnType<typeof makeKeyDownHandler>>[0]);
    press('Delete');
    expect([onDelete.mock.calls.length, onClick.mock.calls.length]).toEqual([1, 0]);
    press('Enter');
    expect([onDelete.mock.calls.length, onClick.mock.calls.length]).toEqual([1, 1]);
  });

  it('makes the root a tab stop for removal only when deletable, with an onDelete, and not disabled', () => {
    expect(deletesFromRoot(false, true, act)).toBe(true);
    expect(deletesFromRoot(true, true, act)).toBe(false);
    expect(deletesFromRoot(false, false, act)).toBe(false);
    expect(deletesFromRoot(false, true, undefined)).toBe(false);
  });
});

describe('the colours of a chip, by condition', () => {
  it('draws an outlined accent chip’s border and glyphs in its role, not in the neutral grey', () => {
    expect(chipColours(light, outlinedPrimary, 'rest').mark).not.toBe(chipColours(light, { variant: 'outlined', color: 'neutral' }, 'rest').mark);
  });

  it('steps an opaque selected ground under a press, where the theme’s other wash would lose it', () => {
    const { palette } = light;
    const solved = { ...light, palette: { ...palette, action: { ...palette.action, selected: '#dddddd' } } };
    const { ground = '' } = chipColours(solved, { variant: 'outlined', color: 'neutral', selected: true }, 'pressed');
    expect(isTranslucent(ground)).toBe(false);
    expect(ground).not.toBe('#dddddd');
  });

  it.each(['#777777', '#fdf3d8', '#1b2a4a'])('gives an outlined chip in a Box filled %s a line of its own only where it has a ground', (fill) => {
    for (const mode of ['light', 'dark'] as const) {
      const theme = { ...createUiTheme({ mode }), paintedOn: { grounds: [], typedOn: [], fill: [fill] } };
      for (const color of ['neutral', 'primary', 'danger'] as const) {
        expect(chipColours(theme, { variant: 'outlined', color }, 'rest').edge, `${mode} ${color}`).toBeUndefined();
        const picked = chipColours(theme, { variant: 'outlined', color, selected: true }, 'rest');
        // Its border is the mark: a line is stated only where that mark is lost on the fill, and then it is another colour.
        if (picked.edge !== undefined) expect(picked.edge, `${mode} ${color} picked`).not.toBe(picked.mark);
      }
    }
  });

  it('draws the line of a see-through ground from that ground as it lies over the fill, not from black', () => {
    const theme = { ...light, paintedOn: { grounds: [], typedOn: [], fill: ['#0288d1'] } };
    const { edge = '' } = chipColours(theme, { variant: 'soft', color: 'neutral' }, 'rest');
    // The fill shows through an 8% ground, so the nearest shade that reads beside it keeps some of its blue.
    expect(edge).toMatch(/^rgb\(/);
    expect(edge).not.toBe('rgb(0, 0, 0)');
  });

  it('puts the line of an outlined chip in its border, never in a second line inside it', () => {
    const ui = createUiTheme({ brandPalette: solveBrandPalette({ mode: 'light', primary: '#777777' }) });
    const theme = { ...mounted(ui), paintedOn: { grounds: [], typedOn: [], fill: ['#ed6c02'] } };
    const picked: Args = { variant: 'outlined', color: 'danger', selected: true, clickable: false };
    const { edge, mark } = chipColours(theme, picked, 'rest');
    expect(edge).toBeDefined();
    expect(edge).not.toBe(mark);
    const look = lookOf(picked, theme);
    expect(look.borderColor).toBe(edge);
    expect(look.boxShadow).toBeUndefined();
  });

  it('gives an Avatar the ground of its own colour', () => {
    const theme = mounted(light);
    const primary = avatarPaint(theme, 'primary').ground;
    expect(avatarPaint(theme, 'secondary').ground).not.toBe(primary);
    expect(avatarPaint(theme, 'neutral').ground).not.toBe(primary);
  });
});

describe('the web styles of a chip, by condition', () => {
  it('states a border colour for an outlined chip alone: the mark, or the label’s ink where it is inline and not dashed', () => {
    const { words, mark } = chipColours(light, outlinedPrimary, 'rest');
    expect(words).not.toBe(mark);
    expect(lookOf({ ...outlinedPrimary, clickable: false }).borderColor).toBe(mark);
    expect(lookOf({ ...outlinedPrimary, clickable: false, inline: true }).borderColor).toBe(words);
    expect(lookOf({ ...outlinedPrimary, clickable: false, inline: true, dashed: true }).borderColor).toBe(mark);
    expect(lookOf({ variant: 'filled', color: 'primary', clickable: false })).not.toHaveProperty('borderColor');
  });

  it('widens the border of an inline outlined chip alone', () => {
    const inlineOf = (variant: ChipLook['variant']): Layer => layers({ variant, color: 'neutral', clickable: false, inline: true }).find((layer) => 'verticalAlign' in layer) ?? {};
    expect(inlineOf('outlined')).toHaveProperty('borderWidth');
    expect(inlineOf('filled')).not.toHaveProperty('borderWidth');
    expect(inlineOf('soft')).not.toHaveProperty('borderWidth');
  });

  it('lifts under the pointer only a chip that acts', () => {
    expect(lookOf({ variant: 'filled', color: 'primary', clickable: true })).toHaveProperty('&:hover');
    expect(lookOf({ variant: 'filled', color: 'primary', clickable: false })).not.toHaveProperty('&:hover');
  });

  it('paints a filled chip in focus as under the pointer, and rings it in two tones, not in its ink', () => {
    const filled: Args = { variant: 'filled', color: 'primary', clickable: true };
    const { ground } = chipColours(light, filled, 'pressed');
    expect(ground).not.toBe(chipColours(light, filled, 'rest').ground);
    const focus = lookOf(filled)[FOCUS] as Layer;
    expect(focus.backgroundColor).toBe(ground);
    expect(focus).not.toHaveProperty('outlineColor');
    const ring = layers(filled).slice(1).find((layer) => FOCUS in layer)?.[FOCUS] as Layer;
    expect(ring.outlineColor).toBe(light.palette.text.primary);
  });

  it('keeps the line of a fill the page swallows under the focus ring', () => {
    const pale = createUiTheme({ brandPalette: solveBrandPalette({ mode: 'light', primary: '#fdf3d8' }) });
    const filled: Args = { variant: 'filled', color: 'primary', clickable: true };
    const { edge = '' } = chipColours(pale, filled, 'rest');
    expect(edge).not.toBe('');
    const ring = layers(filled, mounted(pale)).slice(1).find((layer) => FOCUS in layer)?.[FOCUS] as Layer;
    expect(ring.boxShadow).toContain(`inset 0 0 0`);
    expect(ring.boxShadow).toContain(edge);
  });
});
