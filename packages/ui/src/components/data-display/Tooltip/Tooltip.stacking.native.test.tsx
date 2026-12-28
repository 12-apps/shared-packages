import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { Select } from '../../form/Select/Select.native';
import { Box } from '../../layout/Box/Box.native';

const noop = (): void => undefined;
const options = [
  { value: 'a', label: 'Mesa A' },
  { value: 'b', label: 'Mesa B' },
];

const select = (
  <Select data-testid="field" aria-label="Mesa" options={options} value="a" onChange={noop} />
);

const layerOf = (testID: string): string => screen.getByTestId(testID).style.zIndex;

/**
 * The fields after a `Tooltip` are siblings of its wrapper, not of the child, so
 * a list the child opens in place is over them only while the wrapper is.
 */
describe('Tooltip around a control that opens a list in place (native)', () => {
  it.each<[string, React.ReactElement]>([
    ['the child itself', select],
    ['a control inside the child', <Box key="box">{select}</Box>],
  ])('raises its wrapper while the list is open: %s', (_name, child) => {
    render(
      <Tooltip title="Dica" data-testid="tip">
        {child}
      </Tooltip>,
    );
    expect(layerOf('tip-trigger')).toBe('');

    fireEvent.click(screen.getByTestId('field-select'));
    expect(Number(layerOf('tip-trigger'))).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('field-option-b'));
    expect(layerOf('tip-trigger')).toBe('');
  });

  it('raises the wrapper with an empty title too, which holds the child in the same place', () => {
    render(
      <Box data-testid="row">
        <Tooltip title="">{select}</Tooltip>
      </Box>,
    );
    fireEvent.click(screen.getByTestId('field-select'));
    expect(Number((screen.getByTestId('row').firstElementChild as HTMLElement).style.zIndex)).toBeGreaterThan(0);
  });

  it('raises every wrapper around it, one inside another', () => {
    render(
      <Tooltip title="Fora" data-testid="outer">
        <Box>
          <Tooltip title="Dentro" data-testid="inner">
            {select}
          </Tooltip>
        </Box>
      </Tooltip>,
    );
    fireEvent.click(screen.getByTestId('field-select'));

    expect(Number(layerOf('inner-trigger'))).toBeGreaterThan(0);
    expect(Number(layerOf('outer-trigger'))).toBeGreaterThan(0);
  });
});
