import * as React from 'react';

import { carouselWordsCases } from './__tests__/carousel-words.cases';
import { Carousel } from './Carousel.native';
import type { CarouselProps } from './Carousel.types.native';
import { PT_BR_CAROUSEL_COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';

const SLIDE = [{ id: 'a', title: 'Title', description: 'Description', content: 'Plain' }];
const PHOTO = SLIDE.map((slide) => ({ ...slide, content: null, image: 'https://x.test/a.jpg' }));

const carousel = (look: Partial<CarouselProps>): React.ReactElement => <Carousel copy={PT_BR_CAROUSEL_COPY} items={SLIDE} {...look} />;

carouselWordsCases({
  name: 'native',
  words: 3,
  looks: {
    default: carousel({}),
    glass: carousel({ variant: 'glass', glass: true }),
    gradient: carousel({ variant: 'gradient', gradient: true }),
  },
  own: { cards: carousel({ variant: 'cards' }), 'a photo': carousel({ items: PHOTO }) },
  boxed: (theme, children, fill) => (
    <UiProvider theme={theme}>
      <Box bg={fill} testID="box">{children}</Box>
    </UiProvider>
  ),
});
