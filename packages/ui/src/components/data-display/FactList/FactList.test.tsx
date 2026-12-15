import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { FactList } from './FactList';
import { factListStacks } from './FactList.metrics';

describe('FactList (web)', () => {
  it('is a description list: one term and one definition per fact, a string value as text', () => {
    render(
      <FactList
        dataTestId="facts"
        facts={[
          { key: 'a', label: 'State', value: <b>On</b>, dataTestId: 'va' },
          { key: 'b', label: 'Model', value: 'X1', dataTestId: 'vb' },
        ]}
      />,
    );
    const list = screen.getByTestId('facts').querySelector('dl');
    expect(list).not.toBeNull();
    expect(list?.querySelectorAll('dt')).toHaveLength(2);
    expect(screen.getByTestId('va')).toContainHTML('<b>On</b>');
    expect(screen.getByTestId('vb')).toHaveTextContent('X1');
    expect(screen.getByTestId('vb').tagName).toBe('DD');
  });

  it('stacks below its width, and before it is measured', () => {
    expect(factListStacks(null, 444)).toBe(true);
    expect(factListStacks(443.9, 444)).toBe(true);
    expect(factListStacks(444, 444)).toBe(false);
  });
});
