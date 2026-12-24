import { describeOwnGroundMarks, type GroundParts } from './own-ground-marks.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Carousel } from '../../../data-display/Carousel/Carousel.native';
import { CarouselArrows } from '../../../data-display/Carousel/Carousel.parts.native';
import { Breadcrumbs } from '../../../navigation/Breadcrumbs/Breadcrumbs.native';
import { Blockquote } from '../../../typography/Blockquote/Blockquote.native';
import { Text } from '../../../typography/Text/Text.native';
import { Box } from '../../Box/Box.native';
import { Card } from '../Card.native';

describeOwnGroundMarks('native', { Provider: UiProvider, Box, Card, Text, Carousel, CarouselArrows, Blockquote, Breadcrumbs } as unknown as GroundParts);
