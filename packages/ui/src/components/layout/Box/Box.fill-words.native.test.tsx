import * as React from 'react';
import { View } from 'react-native';

import { fillWordsCases } from './__tests__/Box.fill-words.cases';
import { Box } from './Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { EN_US_MAP_PREVIEW_COPY } from '../../../en-US.data-display';
import { PT_BR_PASSWORD_STRENGTH_COPY } from '../../../pt-BR.form';
import { Alert } from '../../data-display/Alert/Alert.native';
import { MapPreview } from '../../data-display/MapPreview/MapPreview.native';
import { Timeline } from '../../data-display/Timeline/Timeline.native';
import { Calendar } from '../../form/Calendar/Calendar.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { Label } from '../../form/Label/Label.native';
import { PasswordStrength } from '../../form/PasswordStrength/PasswordStrength.native';
import { RadioGroup } from '../../form/RadioGroup/RadioGroup.native';
import { Slider } from '../../form/Slider/Slider.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Textarea } from '../../form/Textarea/Textarea.native';
import { ToggleGroup } from '../../form/ToggleGroup/ToggleGroup.native';
import { Blockquote } from '../../typography/Blockquote/Blockquote.native';
import { Code } from '../../typography/Code/Code.native';
import { Text } from '../../typography/Text/Text.native';
import { Card } from '../Card/Card.native';

const OPTIONS = [{ value: 'a', label: 'First' }, { value: 'b', label: 'Second' }];

/** A host's words back on the page: the one line `Box.md` gives for a paper the host paints itself. */
const ON_PAPER = <Box bg="paper"><Text>Said</Text><Text color="secondary">Quiet</Text></Box>;

fillWordsCases({
  name: 'native',
  boxed: (theme, children, fill) => (
    <UiProvider theme={theme}>
      <Box {...fill} testID="box">{children}</Box>
    </UiProvider>
  ),
  labels: (
    <>
      <Switch label="Switch" />
      <Slider label="Slider" value={40} showValue />
      <RadioGroup aria-label="Radio" value="a" options={OPTIONS} />
      <Checkbox label="Checkbox" />
      <Label>Label</Label>
      <Text>Text</Text>
      <Text color="secondary">Quieter</Text>
    </>
  ),
  words: 9,
  papers: {
    'Alert, glass,': <Alert variant="glass" title="Note" description="Seen through" animate={false} />,
    Blockquote: <Blockquote variant="citation"><Text>Quoted</Text></Blockquote>,
    Calendar: <Calendar ariaLabel="Dates" />,
    Card: <Card><Text color="secondary">Inside</Text></Card>,
    Code: <Code variant="block">const a = 1;</Code>,
    MapPreview: <MapPreview copy={EN_US_MAP_PREVIEW_COPY} center={{ lat: 10, lng: 20 }} animated={false} />,
    PasswordStrength: <PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value="abc" showRequirements showSuggestions />,
    Textarea: <Textarea value="Typed" onChange={() => undefined} />,
    Timeline: <Timeline animated={false} items={[{ id: '1', title: 'Placed', description: 'By phone', timestamp: '10:00' }]} />,
    ToggleGroup: <ToggleGroup look="framed" options={OPTIONS} value="a" />,
  },
  // The pill's word and the tips.
  heldThrough: { PasswordStrength: /^(?:Muito fraca$|•)/u },
  foreign: {
    'a View': (color) => <View style={{ backgroundColor: color }}>{ON_PAPER}</View>,
  },
});
