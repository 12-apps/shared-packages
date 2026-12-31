import MuiBox from '@mui/material/Box/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { fillWordsCases, inkOf } from './__tests__/Box.fill-words.cases';
import { clearStyles, FreshStyles } from './__tests__/FreshStyles';
import { Box } from './Box';
import { ThemeProvider, createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { EN_US_MAP_PREVIEW_COPY } from '../../../en-US.data-display';
import { PT_BR_PASSWORD_STRENGTH_COPY } from '../../../pt-BR.form';
import { Alert } from '../../data-display/Alert/Alert';
import { MapPreview } from '../../data-display/MapPreview/MapPreview';
import { Timeline } from '../../data-display/Timeline/Timeline';
import { Calendar } from '../../form/Calendar/Calendar';
import { Checkbox } from '../../form/Checkbox/Checkbox';
import { Label } from '../../form/Label/Label';
import { PasswordStrength } from '../../form/PasswordStrength/PasswordStrength';
import { RadioGroup } from '../../form/RadioGroup/RadioGroup';
import { Slider } from '../../form/Slider/Slider';
import { Switch } from '../../form/Switch/Switch';
import { Textarea } from '../../form/Textarea/Textarea';
import { ToggleGroup } from '../../form/ToggleGroup/ToggleGroup';
import { Blockquote } from '../../typography/Blockquote/Blockquote';
import { Code } from '../../typography/Code/Code';
import { Text } from '../../typography/Text/Text';
import { Card } from '../Card/Card';

const OPTIONS = [{ value: 'a', label: 'First' }, { value: 'b', label: 'Second' }];

/** A host's words back on the page: the one line `Box.md` gives for a paper the host paints itself. */
const ON_PAPER = <Box bg="paper"><p>Plain</p><Text>Said</Text><Text color="secondary">Quiet</Text></Box>;

afterEach(clearStyles);

fillWordsCases({
  name: 'web',
  boxed: (theme, children, fill) => (
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box {...fill} dataTestId="box">{children}</Box>
      </ThemeProvider>
    </FreshStyles>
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
    'a div': (color) => <div style={{ backgroundColor: color }}>{ON_PAPER}</div>,
    'a Box of MUI': (color) => <MuiBox sx={{ bgcolor: color }}>{ON_PAPER}</MuiBox>,
  },
});

describe("a slider's bubble that paints nothing, inside a filled Box, web (FUT-8028)", () => {
  it.each(['main', 'solid'] as const)('is written in an ink that reads on the fill: %s', (bgStep) => {
    for (const primary of ['#d8337b', '#6465f1', '#f0c94a']) {
      const theme = createUiTheme({ mode: 'dark', palette: { primary } });
      const { container, unmount } = render(
        <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
          <Box bg="primary" bgStep={bgStep} dataTestId="box"><Slider value={40} valueLabelDisplay="on" /></Box>
        </ThemeProvider>,
      );
      const bubble = container.querySelector('.MuiSlider-valueLabel') as Element;
      const fill = getComputedStyle(screen.getByTestId('box')).backgroundColor;
      expect(exactSeen(inkOf(bubble), fill), primary).toBeGreaterThanOrEqual(4.5);
      unmount();
    }
  });
});
