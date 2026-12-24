import { describeSeeThroughCards, type CardParts } from './see-through-cards.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Text } from '../../../typography/Text/Text.native';
import { Box } from '../../Box/Box.native';
import { cardWashes } from '../Card.look.native';
import { Card } from '../Card.native';

describeSeeThroughCards('native', { id: 'testID', stops: 1, Box, Card, Text, Provider: UiProvider, washes: cardWashes } as unknown as CardParts);
