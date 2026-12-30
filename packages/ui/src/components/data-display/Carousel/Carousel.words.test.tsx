import * as React from 'react';
import { afterEach } from 'vitest';

import { carouselWordsCases } from './__tests__/carousel-words.cases';
import { Carousel } from './Carousel';
import type { CarouselProps } from './Carousel.types';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { PT_BR_CAROUSEL_COPY } from '../../../pt-BR';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { alpha, blend } from '../../../tokens/color';
import { Box } from '../../layout/Box/Box';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { Text } from '../../typography/Text/Text';

const SLIDE = [{ id: 'a', title: 'Title', description: 'Description', content: <><p>Plain</p><Text>Said</Text></> }];
const PHOTO = SLIDE.map((slide) => ({ ...slide, content: null, image: 'https://x.test/a.jpg' }));

const carousel = (look: Partial<CarouselProps>): React.ReactElement => <Carousel copy={PT_BR_CAROUSEL_COPY} items={SLIDE} {...look} />;

afterEach(clearStyles);

carouselWordsCases({
  name: 'web',
  words: 4,
  looks: {
    default: carousel({}),
    glass: carousel({ variant: 'glass', glass: true }),
    'glass, near opaque': carousel({ variant: 'glass' }),
    gradient: carousel({ variant: 'gradient', gradient: true }),
    'gradient, unpainted': carousel({ variant: 'gradient' }),
  },
  own: { cards: carousel({ variant: 'cards' }), 'a photo': carousel({ items: PHOTO }) },
  boxed: (theme, children, fill) => (
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box bg={fill} dataTestId="box">{children}</Box>
      </ThemeProvider>
    </FreshStyles>
  ),
  // The two ends of the frame's gradient, a tenth of each.
  grounds: (look, { palette: { primary } }, ground) =>
    look === 'gradient' ? [primary.light, primary.dark].map((end) => blend(ground, alpha(end, 1), 0.1)) : [ground],
});
