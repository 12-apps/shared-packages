import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Banner, bannerHue } from './Banner.native';
import { drawnColour, runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

/** FUT-8538: children and an icon that are text read inside a `Text`, in the banner's own style. */
describe('Banner (native) text children and icon', () => {
  it('draws a fragment and a number child inside a Text, as a string child is drawn', () => {
    const { container } = render(
      <>
        <Banner variant="info" dismissLabel="Fechar">Texto</Banner>
        <Banner variant="info" dismissLabel="Fechar">
          <>{3} itens</>
        </Banner>
        <Banner variant="info" dismissLabel="Fechar">{42}</Banner>
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const plain = runLook(textRun(container, 'Texto'));
    expect(runLook(textRun(container, '3 itens'))).toEqual(plain);
    expect(runLook(textRun(container, '42'))).toEqual(plain);
  });

  it('draws a string and a number icon inside a Text, in the variant’s hue', () => {
    const { container } = render(
      <>
        <Banner variant="info" dismissLabel="Fechar" icon="★" description="a" />
        <Banner variant="info" dismissLabel="Fechar" icon={7} description="b" />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const hue = drawnColour(bannerHue(theme, 'info').main);
    expect(textRun(container, '★')).toHaveStyle({ color: hue });
    expect(textRun(container, '7')).toHaveStyle({ color: hue });
  });
});
