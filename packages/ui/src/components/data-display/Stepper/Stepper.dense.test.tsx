import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Stepper } from './Stepper';

const steps = [{ id: 'a', label: 'Ordered' }, { id: 'b', label: 'Packing' }];

const draw = (dense?: boolean) => render(<Stepper steps={steps} activeId="b" size="xs" dense={dense} />);

/** What the row writes for every word inside it. jsdom weighs no specificity, so the rule itself is read. */
const wordRules = (): string[] => {
  const names = [...screen.getByTestId('stepper-container').classList];
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((text) => names.some((name) => text.startsWith(`.${name} .MuiTypography-root`)))
    .map((text) => text.slice(text.indexOf('{') + 1, -1).trim());
};

describe('Stepper dense (web)', () => {
  it('sets its labels at 11px, drops the column floor and shortens the connector, none of it following the root font size', () => {
    draw(true);
    expect(wordRules()).toEqual(['font-size: 11px; line-height: 1.25;']);
    expect(screen.getByTestId('stepper-step-content-0')).toHaveStyle({ minWidth: '0' });
    expect(screen.getByTestId('stepper-connector-0')).toHaveStyle({ marginLeft: '6px', marginRight: '6px', minWidth: '6px' });
  });

  it('is off by default', () => {
    draw();
    expect(wordRules()).toEqual([]);
    expect(screen.getByTestId('stepper-connector-0')).toHaveStyle({ marginLeft: '0.5rem', minWidth: '0.5rem' });
  });
});
