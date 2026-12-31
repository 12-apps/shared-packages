import * as React from 'react';

import { wordsInARowCases } from './words-in-a-row.cases';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Box } from '../../layout/Box/Box';
import { InlineConfirm } from '../InlineConfirm/InlineConfirm';
import { UploadProgress } from '../UploadProgress/UploadProgress';

const CONFIRM = { open: true, title: 'Remove it?', description: 'It leaves the list.', irreversibleNote: 'It cannot be undone.', confirmText: 'Remove', cancelText: 'Keep' };
const COPY = {
  preparing: 'Preparing',
  sending: 'Sending',
  saving: 'Saving',
  step: (n: number, of: number) => `${n} of ${of}`,
  secondsLeft: (n: number) => `${n} s left`,
  totalSecondsLeft: (n: number) => `${n} s in all`,
  percent: (n: number) => `${n}%`,
};
const failing = (): Promise<never> => Promise.reject(new Error('It did not work.'));

wordsInARowCases({
  name: 'web',
  parts: {
    InlineConfirm: {
      part: <InlineConfirm {...CONFIRM} onConfirm={failing} onCancel={() => undefined} />,
      words: ['Remove it?', 'It leaves the list.', 'It cannot be undone.', 'It did not work.'],
      press: 'inline-confirm-confirm',
    },
    'UploadProgress, no estimate': {
      part: <UploadProgress copy={COPY} progress={{ stage: 'preparing', fraction: null, secondsLeft: null, step: 1, totalSecondsLeft: null }} />,
      words: ['Preparing'],
      marks: ['upload-progress-spinner'],
    },
    'UploadProgress, on its way': {
      part: <UploadProgress copy={COPY} progress={{ stage: 'preparing', fraction: 0.3, secondsLeft: 4, step: 1, totalSecondsLeft: 6 }} />,
      words: ['Preparing', '1 of 3', '6 s in all'],
    },
  },
  boxed: (theme, children, bg) => (
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
      <Box bg={bg} dataTestId="box">{children}</Box>
    </ThemeProvider>
  ),
});
