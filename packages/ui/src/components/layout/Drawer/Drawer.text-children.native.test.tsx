import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { DrawerHeader } from './index.native';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

/** FUT-8538: a title that is text but not a lone string is the same heading a string title is. */
describe('DrawerHeader (native) text title', () => {
  it('draws a fragment and a number title as the heading a string title draws', () => {
    const { container } = render(
      <>
        <DrawerHeader>Filtros</DrawerHeader>
        <DrawerHeader>
          <>{3} itens</>
        </DrawerHeader>
        <DrawerHeader>{42}</DrawerHeader>
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const plain = runLook(textRun(container, 'Filtros'));
    expect(runLook(textRun(container, '3 itens'))).toEqual(plain);
    expect(runLook(textRun(container, '42'))).toEqual(plain);
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Filtros', '3 itens', '42']);
  });

  it('draws no heading for a title that renders nothing (a false, null or empty child)', () => {
    const show = false as boolean;
    render(
      <>
        <DrawerHeader>{show && 'Filtros'}</DrawerHeader>
        <DrawerHeader>{null}</DrawerHeader>
        <DrawerHeader>{[]}</DrawerHeader>
      </>,
    );
    expect(screen.queryAllByRole('heading')).toEqual([]);
  });
});
