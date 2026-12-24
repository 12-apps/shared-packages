import { describeWordsOnAFill, type FilledParts } from './words-on-a-fill.suite';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Avatar } from '../../data-display/Avatar/Avatar.native';
import { Badge } from '../../data-display/Badge/Badge.native';
import { Chip } from '../../data-display/Chip/Chip.native';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';
import { Link } from '../../navigation/Link/Link.native';
import { Heading } from '../../typography/Heading/Heading.native';
import { Text } from '../../typography/Text/Text.native';
import { Button } from '../Button/Button.native';
import { Toggle } from '../Toggle/Toggle.native';

describeWordsOnAFill('native', { Provider: UiProvider, Box, Card, Button, Chip, Badge, Toggle, Avatar, Text, Heading, Link } as unknown as FilledParts);
