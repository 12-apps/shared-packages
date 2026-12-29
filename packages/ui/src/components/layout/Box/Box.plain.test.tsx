import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import { Stack } from '../Stack/Stack';

/** `plain`: a list or a fieldset without the browser's look, still announced as what it is. */

const styleOf = (): CSSStyleDeclaration => getComputedStyle(screen.getByTestId('box'));

describe('Box (web): plain', () => {
  it('is one of the box\'s own props, never an attribute of the element', () => {
    render(<Box component="ul" plain dataTestId="box" />);
    expect(BOX_BASE_KEYS).toContain('plain');
    expect(screen.getByTestId('box').hasAttribute('plain')).toBe(false);
  });

  it.each(['ul', 'ol', 'dl', 'fieldset'] as const)('draws a %s with no bullets, margin, padding or border', (component) => {
    render(<Box component={component} plain dataTestId="box" />);
    const style = styleOf();
    expect(style.listStyle).toBe('none');
    expect([style.marginTop, style.marginLeft, style.paddingTop, style.paddingLeft]).toEqual(['0px', '0px', '0px', '0px']);
    expect(style.borderTopWidth).toBe('0px');
  });

  it('keeps the box\'s own margin, padding, border and layout', () => {
    render(<Stack component="ul" plain gap={1} m={2} pl={1} bordered dataTestId="box" />);
    const style = styleOf();
    expect([style.marginTop, style.paddingLeft, style.paddingTop]).toEqual(['16px', '8px', '0px']);
    expect([style.borderTopWidth, style.borderTopStyle, style.display]).toEqual(['1px', 'solid', 'flex']);
  });

  it('keeps a margin, a padding and a border written by their long names', () => {
    render(<Box component="ul" plain marginTop={2} paddingLeft={3} borderTop={1} dataTestId="box" />);
    const style = styleOf();
    expect([style.marginTop, style.marginBottom]).toEqual(['16px', '0px']);
    expect([style.paddingLeft, style.paddingRight]).toEqual(['24px', '0px']);
    expect([style.borderTopWidth, style.borderBottomWidth]).toEqual(['1px', '0px']);
  });

  it.each(['ul', 'ol'] as const)('says that a plain %s is a list', (component) => {
    render(<Box component={component} plain dataTestId="box"><Box component="li">One</Box></Box>);
    expect(screen.getByTestId('box').getAttribute('role')).toBe('list');
    expect(screen.getByRole('list')).toBe(screen.getByTestId('box'));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it.each(['dl', 'fieldset'] as const)('leaves a %s the role it has', (component) => {
    render(<Box component={component} plain dataTestId="box" />);
    expect(screen.getByTestId('box').hasAttribute('role')).toBe(false);
  });

  it('gives way to the role the caller names', () => {
    render(<Box component="ul" plain role="listbox" aria-label="Sizes" />);
    expect(screen.getByRole('listbox', { name: 'Sizes' })).toBeTruthy();
    expect(screen.queryAllByRole('list')).toHaveLength(0);
  });

  it('is off unless asked: a list keeps the browser\'s look and no role', () => {
    render(<><Box component="ul" dataTestId="box" /><Box component="ul" plain={false} dataTestId="off" /></>);
    expect(screen.getByTestId('box').hasAttribute('role')).toBe(false);
    expect(screen.getByTestId('off').className).toBe(screen.getByTestId('box').className);
  });
});
