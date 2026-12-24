import { describeWordsOnASurface, type SurfaceParts } from './words-on-a-surface.suite';
import { UiProvider } from '../../../provider/UiProvider.native';
import { FleetRoster } from '../../data-display/FleetMap/FleetRoster.native';
import { NotificationStatusNotice as Notice } from '../../feedback/NotificationStatusNotice/NotificationStatusNotice.native';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';
import { Button } from '../Button/Button.native';
import { CategorySelect } from '../CategorySelect/CategorySelect.native';
import { FormControl, FormLabel, FormMessage } from '../Form/index.native';

describeWordsOnASurface('native', { id: 'testID', stops: ['primary'], Provider: UiProvider, Box, Card, CategorySelect, FleetRoster, FormControl, FormLabel, FormMessage, Notice, Button } as unknown as SurfaceParts);
