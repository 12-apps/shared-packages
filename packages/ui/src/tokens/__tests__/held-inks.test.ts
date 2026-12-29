/** Every ink the family and the editors ask for is held on ALL that is painted under it, and starts from the colour it names (FUT-8230). */
import { expect, it } from 'vitest';

import { ANY_SEED, heldForAnySeed } from './any-seed';
import { blockGround, chipGround, chipHoverGround, codeInk, copyIconInk, highlightStops, languageInk } from '../../components/typography/Code/Code.inks';
import { quoteGround, quoteInks } from '../../components/typography/Blockquote/Blockquote.inks';
import { captionInk, frameStops, loadingInk, toolbarGround } from '../../components/form/CodeEditor/CodeEditor.inks';
import * as rich from '../../components/form/RichTextEditor/RichTextEditor.inks';
import { inkOf, washGrounds } from '../../components/typography/Text/Text.ink';
import { iconFill } from '../../icons/icon-color';
import { alpha, darken } from '../color';
import { paintedOver } from '../hold-contrast';
import { createUiTheme } from '../theme';

const HOSTS = { light: createUiTheme({ mode: 'light' }), dark: createUiTheme({ mode: 'dark' }) };

heldForAnySeed('the family and the editors', (seed, { mode, page, paper, contrast }) => {
  const { palette, ...host } = HOSTS[mode];
  const text = { ...palette.text, primary: seed, secondary: darken(seed, 0.1) };
  const role = { ...palette.primary, main: seed };
  const theme = { ...host, uiSurfaces: undefined, contrast, palette: { ...palette, text, primary: role, success: role, background: { default: page, paper }, action: { ...palette.action, active: '#777777' } } };
  const source = { mode, text, page, paper, washes: [palette.action.hover, palette.action.selected], theme };
  const stack = (...layers: (string | readonly string[])[]): string[] => layers.reduce<string[]>((under, layer) => paintedOver([layer].flat(), under), [page, paper]);
  const [block, bar, body] = [blockGround(theme), [frameStops(theme), toolbarGround(theme)], [paper, [paper, rich.quoteGround(theme), rich.codeGround(theme)]]];
  return [
    { what: 'highlighted code', ink: codeInk(theme, 'highlight'), on: stack(highlightStops(theme)), typed: seed },
    { what: 'a block of code', ink: codeInk(theme, 'block'), on: stack(block), typed: mode === 'light' ? seed : '#fff' },
    { what: 'its language', ink: languageInk(theme, 'block'), on: stack(block, chipGround(theme)) },
    { what: 'its copied mark', ink: copyIconInk(theme, 'block', true), on: stack(block, [chipGround(theme), chipHoverGround(theme)]), as: 'nonText', typed: seed },
    { what: 'a quote', ink: quoteInks(theme, 'bordered', seed).text, on: stack(quoteGround(theme, 'bordered', seed)), typed: seed },
    { what: 'the bar of the code editor', ink: captionInk(theme), on: stack(...bar), typed: text.secondary },
    { what: 'its loading words', ink: loadingInk(theme), on: stack(frameStops(theme)), typed: text.secondary },
    { what: 'rich text', ink: rich.textInk(theme), on: stack(...body), typed: seed },
    { what: 'its hint', ink: rich.hintInk(theme), on: [paper], typed: text.secondary },
    { what: 'its counter near the limit', ink: rich.counterInk(theme, '#d32f2f'), on: [paper], typed: '#d32f2f' },
    { what: 'the body ink on a wash', ink: inkOf('neutral', 'onWash', source), on: washGrounds(source), typed: seed },
    { what: 'an icon on a wash', ink: iconFill(theme, 'primary', '', 'onWash'), on: washGrounds(source), as: 'nonText', typed: seed },
    { what: 'the body ink on its tint', ink: inkOf('neutral', 'onTint', source), on: stack([alpha(seed, 0.08), alpha(seed, 0.18)]), typed: seed },
    { what: 'a word on its own wash', ink: inkOf('neutral', 'main', { ...source, under: alpha(seed, 0.2) }), on: stack(alpha(seed, 0.2)), typed: seed },
  ];
}, ANY_SEED.slice(0, 150));

it('draws a fill\'s other ink, not a darker shade of the pair, where the pair does not read', () => {
  const { palette } = HOSTS.light;
  const source = { mode: 'light' as const, text: palette.text, page: '#fff', paper: '#fff', role: { ...palette.primary, main: '#ed6c02', contrastText: '#fff' } };
  expect(inkOf('primary', 'onFill', source)).toBe('rgba(0, 0, 0, 0.87)');
});

it('writes the language of a block quieter than its code', () => expect(languageInk(HOSTS.light, 'block')).toBe('rgba(0, 0, 0, 0.7)'));
