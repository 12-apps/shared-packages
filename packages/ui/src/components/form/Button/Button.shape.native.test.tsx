import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { oneLine } from '../../../button-extras/index.native';
import { Button } from './Button.native';
import { BUTTON_DENSE_PADDING, BUTTON_SIZES } from './Button.metrics';
import { shapeStyles } from './Button.native.tap';
import { Box } from '../../layout/Box/Box.native';
import type { FillsRow } from '../../layout/Box/row-fill.native';
import { DEFAULT_FIELD_HEIGHT, fieldHeightPx } from '../../../tokens/field-height.core';

const SM_HEIGHT = fieldHeightPx(DEFAULT_FIELD_HEIGHT, 'sm');
const SQUARE_44 = { width: '44px', height: '44px', minWidth: '0px', minHeight: '0px', paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px', paddingBottom: '0px' };

describe('Button tapSize (native)', () => {
  it('draws a text-labelled button as a square of that many px, with no padding and no minimum', () => {
    render(
      <Button variant="outline" size="sm" tapSize={44} dataTestId="plus">
        +
      </Button>,
    );
    expect(screen.getByTestId('plus')).toHaveStyle(SQUARE_44);
    expect(screen.getByTestId('plus')).toHaveStyle({ alignItems: 'center', justifyContent: 'center' });
  });

  it('draws an icon-only button as that square too, not the size\'s own', () => {
    render(<Button size="sm" tapSize={44} icon={<i />} aria-label="Mais" dataTestId="icon" />);
    expect(screen.getByTestId('icon')).toHaveStyle(SQUARE_44);
  });

  it('wins over minTapHeight, and over fullWidth in a column and in a row', () => {
    render(
      <>
        <Button size="sm" tapSize={32} minTapHeight={48} fullWidth dataTestId="column">
          +
        </Button>
        <Box direction="row">
          <Button size="sm" tapSize={32} fullWidth dataTestId="row">
            +
          </Button>
        </Box>
      </>,
    );
    expect(screen.getByTestId('column')).toHaveStyle({ width: '32px', height: '32px', minHeight: '0px' });
    expect(screen.getByTestId('row')).toHaveStyle({ width: '32px' });
    expect(getComputedStyle(screen.getByTestId('row')).flexGrow).toBe('');
  });

  it('is not a full line of its own for the box around it, fullWidth or not', () => {
    const { inlineLevel } = Button as FillsRow;
    if (typeof inlineLevel !== 'function') throw new Error('Button.inlineLevel is a function of its props');
    expect(inlineLevel({ fullWidth: true, tapSize: 44 })).toBe(true);
    expect(inlineLevel({ fullWidth: true, inline: true, tapSize: 44 })).toBe(false);
    expect(inlineLevel({ fullWidth: true, inline: true })).toBe(false);
    expect(inlineLevel({ fullWidth: true })).toBe(false);
    expect(inlineLevel({})).toBe(true);
  });

  it('wins over dense, and is ignored by an inline button', () => {
    expect(shapeStyles('sm', { tapSize: 44, dense: true, iconOnly: false })).toEqual([
      { width: 44, height: 44, minWidth: 0, minHeight: 0, paddingHorizontal: 0, paddingVertical: 0 },
    ]);
    expect(shapeStyles('sm', { tapSize: 44, dense: true, inline: true, iconOnly: false })).toEqual([]);
    render(
      <Button variant="text" size="sm" inline tapSize={44} dataTestId="inline">
        Copiar
      </Button>,
    );
    expect(screen.getByTestId('inline')).not.toHaveStyle({ width: '44px' });
  });

  it('leaves a button without it as it was', () => {
    render(<Button size="sm" dataTestId="plain">+</Button>);
    expect(screen.getByTestId('plain')).toHaveStyle({ minHeight: `${SM_HEIGHT}px`, minWidth: '64px', paddingLeft: `${BUTTON_SIZES.sm.paddingHorizontal}px` });
    expect(getComputedStyle(screen.getByTestId('plain')).width).toBe('');
    expect(shapeStyles('md', { iconOnly: false })).toEqual([]);
  });
});

describe('Button dense (native)', () => {
  it('draws the size\'s inline padding one step down and keeps its height and minimum width', () => {
    render(
      <>
        <Button variant="text" size="sm" dense minTapHeight={40} dataTestId="dense">
          Relatar problema
        </Button>
        <Button variant="text" size="sm" minTapHeight={40} dataTestId="plain">
          Relatar problema
        </Button>
      </>,
    );
    const floor = `${Math.max(SM_HEIGHT, 40)}px`;
    expect(screen.getByTestId('dense')).toHaveStyle({ paddingLeft: '8px', paddingRight: '8px', paddingTop: '0px', minHeight: floor, minWidth: '64px' });
    expect(screen.getByTestId('plain')).toHaveStyle({ paddingLeft: '12px', paddingRight: '12px', minHeight: floor, minWidth: '64px' });
  });

  it('reads each size\'s number from the shared metrics', () => {
    for (const size of ['xs', 'sm', 'md', 'lg', 'xl'] as const) {
      expect(shapeStyles(size, { dense: true, iconOnly: false }), size).toEqual([{ paddingHorizontal: BUTTON_DENSE_PADDING[size] }]);
    }
  });

  it('does nothing on an icon-only or an inline button', () => {
    expect(shapeStyles('sm', { dense: true, iconOnly: true })).toEqual([]);
    expect(shapeStyles('sm', { dense: true, inline: true, iconOnly: false })).toEqual([]);
    render(<Button size="sm" dense icon={<i />} aria-label="Mais" dataTestId="icon" />);
    expect(screen.getByTestId('icon')).toHaveStyle({ paddingLeft: '0px', minWidth: `${SM_HEIGHT}px` });
  });
});

describe('Button noWrap (native)', () => {
  it.each([['a flag', true], ['`oneLine`', oneLine]] as const)('as %s is accepted and changes nothing: the label is one line already', (_, noWrap) => {
    render(
      <Button noWrap={noWrap} dataTestId="b">
        Trocar de faixa
      </Button>,
    );
    expect(screen.getByText('Trocar de faixa')).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
  });

  it('wins over wrapLabel', () => {
    render(
      <Button noWrap wrapLabel dataTestId="b">
        Trocar de faixa
      </Button>,
    );
    expect(screen.getByText('Trocar de faixa')).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
  });
});

describe('Button shape props (native)', () => {
  it('never reach the element', () => {
    render(
      <Button tapSize={44} dense noWrap={oneLine} dataTestId="all">
        +
      </Button>,
    );
    const html = screen.getByTestId('all').outerHTML.toLowerCase();
    for (const name of ['tapsize', 'dense', 'nowrap=']) expect(html, name).not.toContain(name);
  });
});

describe('Button flex (native)', () => {
  it('takes a share of the row from nothing, and writes no flex without it', () => {
    render(
      <>
        <Button flex={1} dataTestId="grows">
          Imprimir
        </Button>
        <Button dataTestId="plain">Imprimir</Button>
      </>,
    );
    expect(screen.getByTestId('grows')).toHaveStyle({ flexGrow: '1', flexShrink: '1', flexBasis: '0%' });
    expect(screen.getByTestId('grows')).not.toHaveAttribute('flex');
    expect(getComputedStyle(screen.getByTestId('plain')).flexGrow).not.toBe('1');
  });
});
