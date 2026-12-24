import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Blockquote, blockquoteHue, blockquoteStyle, blockquoteTextStyle } from './Blockquote.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { neutralStep, neutralTones } from '../../../tokens/neutral-tones';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web, so `testID` is `data-testid` and the role
 * is the element the browser draws. What is asserted is the NUMBERS the web
 * `Blockquote` derives its CSS from, not a snapshot.
 */
describe('Blockquote (native)', () => {
  it('renders its children under every spelling of the test id', () => {
    render(
      <>
        <Blockquote testID="a">a</Blockquote>
        <Blockquote dataTestId="b">b</Blockquote>
        <Blockquote {...{ 'data-testid': 'c' }}>c</Blockquote>
      </>,
    );
    for (const id of ['a', 'b', 'c']) expect(screen.getByTestId(id)).toHaveTextContent(id);
  });

  it('is a <blockquote> with the blockquote role, as on the web', () => {
    render(<Blockquote>Quoted</Blockquote>);
    const quote = screen.getByRole('blockquote');
    expect(quote.tagName.toLowerCase()).toBe('blockquote');
    expect(quote).toHaveTextContent('Quoted');
  });

  it('maps the colour as the web does, with neutral on the controls grey', () => {
    const ui = createUiTheme();
    expect(blockquoteHue(ui, 'primary')).toEqual({ main: ui.palette.primary.main, light: ui.palette.primary.light, declared: ui.palette.primary.declared });
    expect(blockquoteHue(ui, 'danger')).toEqual({ main: ui.palette.danger.main, light: ui.palette.danger.light, declared: ui.palette.danger.declared });
    expect(blockquoteHue(ui, 'neutral')).toEqual({ main: neutralStep(ui, 700), light: neutralStep(ui, 500) });
  });

  it('default: a 4px rule in the hue over a 5% wash, 16/24 padding, 1.5em margin', () => {
    const ui = createUiTheme();
    const box = blockquoteStyle(ui, 'default', 'primary');
    expect(box.borderLeftWidth).toBe(4);
    expect(box.borderLeftColor).toBe(ui.palette.primary.main);
    expect(box.backgroundColor).toBe(alpha(tintOf(ui.palette.primary), 0.05));
    expect(box.paddingVertical).toBe(16);
    expect(box.paddingHorizontal).toBe(24);
    expect(box.marginVertical).toBeCloseTo(18 * 1.5);
    expect(box.borderRadius).toBe(ui.radius.md);
  });

  it('bordered: a 2px tinted border, a 3% wash, spacing(3) padding and a doubled radius', () => {
    const ui = createUiTheme();
    const box = blockquoteStyle(ui, 'bordered', 'secondary');
    expect(box.borderWidth).toBe(2);
    expect(box.borderColor).toBe(alpha(ui.palette.secondary.main, 0.2));
    expect(box.backgroundColor).toBe(alpha(tintOf(ui.palette.secondary), 0.03));
    expect(box.padding).toBe(ui.spacing(3));
    expect(box.borderRadius).toBe(ui.radius.md * 2);
  });

  it('citation: the canvas card in light, the paper card with a shadow in dark', () => {
    const light = createUiTheme();
    const card = blockquoteStyle(light, 'citation', 'primary');
    expect(card.backgroundColor).toBe(alpha(neutralTones(light).canvas, 0.95));
    expect(card.borderWidth).toBe(1);
    expect(card.borderColor).toBe(alpha(light.palette.divider, 0.2));
    expect(card.boxShadow).toBeUndefined();
    const dark = createUiTheme({ mode: 'dark' });
    const night = blockquoteStyle(dark, 'citation', 'primary');
    expect(night.backgroundColor).toBe(alpha(dark.palette.background.paper, 0.8));
    expect(night.boxShadow).toBeDefined();
  });

  it('sets the body in 18px italic at 1.6, centred only for a citation', () => {
    const ui = createUiTheme();
    const body = blockquoteTextStyle(ui, 'default');
    expect(body.fontSize).toBe(18);
    expect(body.lineHeight).toBeCloseTo(18 * 1.6);
    expect(body.fontStyle).toBe('italic');
    expect(body.color).toBe(ui.palette.text.primary);
    expect(body.textAlign).toBeUndefined();
    expect(blockquoteTextStyle(ui, 'citation').textAlign).toBe('center');
  });

  it('signs the author with a dash and adds the source below', () => {
    render(
      <Blockquote author="Ada Lovelace" source="Notes, 1843">
        Quoted
      </Blockquote>,
    );
    expect(screen.getByText('— Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('Notes, 1843')).toBeInTheDocument();
  });

  it('fades only the author, and inks the source in the secondary text with no opacity', () => {
    render(
      <Blockquote testID="q" author="Ada Lovelace" source="Notes, 1843">
        Quoted
      </Blockquote>,
    );
    // A 0.7 source inside a 0.8 citation measured 3.77:1 at 12px; text.secondary alone clears 4.5:1.
    expect(screen.getByText('— Ada Lovelace')).toHaveStyle({ opacity: '0.8' });
    const source = screen.getByText('Notes, 1843');
    expect(source).toHaveStyle({ color: createUiTheme().palette.text.secondary });
    expect(source).not.toHaveStyle({ opacity: '0.7' });
    expect(source.parentElement).not.toHaveStyle({ opacity: '0.8' });
  });

  it('draws nothing for an empty author or source', () => {
    render(
      <Blockquote testID="q" author="" source="">
        Quoted
      </Blockquote>,
    );
    expect(screen.getByTestId('q')).toHaveTextContent(/^Quoted$/);
  });

  it('draws the gradient ring only for the bordered variant', () => {
    render(
      <UiProvider>
        <Blockquote testID="bordered" variant="bordered">
          Quoted
        </Blockquote>
        <Blockquote variant="citation">Quoted</Blockquote>
        <Blockquote>Quoted</Blockquote>
      </UiProvider>,
    );
    const rings = screen.getAllByTestId('blockquote-ring');
    expect(rings).toHaveLength(1);
    expect(screen.getByTestId('bordered')).toContainElement(rings[0] ?? null);
  });

  it('forwards the style and starts its own line', () => {
    render(
      <Blockquote testID="q" style={{ marginTop: 3 }}>
        Quoted
      </Blockquote>,
    );
    expect(screen.getByTestId('q')).toHaveStyle({ marginTop: '3px' });
    expect((Blockquote as InlineLevel).inlineLevel).toBe(false);
  });
});
