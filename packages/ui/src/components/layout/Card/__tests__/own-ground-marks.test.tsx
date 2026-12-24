import { describeOwnGroundMarks, type GroundParts } from './own-ground-marks.suite';
import { UiProvider } from '../../../../provider/UiProvider';
import { Carousel } from '../../../data-display/Carousel/Carousel';
import { CarouselArrows } from '../../../data-display/Carousel/Carousel.parts';
import { Breadcrumbs } from '../../../navigation/Breadcrumbs/Breadcrumbs';
import { Blockquote } from '../../../typography/Blockquote/Blockquote';
import { Text } from '../../../typography/Text/Text';
import { WorkflowStep } from '../../../utility/WorkflowStep/WorkflowStep';
import { Box } from '../../Box/Box';
import { Card } from '../Card';

describeOwnGroundMarks('web', { Provider: UiProvider, Box, Card, Text, Carousel, CarouselArrows, Blockquote, Breadcrumbs, WorkflowStep } as unknown as GroundParts);
