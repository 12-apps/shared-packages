import type * as React from 'react';
import { useWindowDimensions, View, type Text as RNText } from 'react-native';

import { Dialog } from '../Dialog/Dialog.native';
import { DialogContent } from '../Dialog/DialogParts.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { SequenceHeader } from './SequenceResolver.header.native';
import { bodyContentStyle, chromeStyle, paperStyle } from './SequenceResolver.look.native';
import type { Screen } from './SequenceResolver.run';
import type { SequenceResolverLabels } from './SequenceResolver.types.native';

export interface ResolverFrameProps {
  shown: boolean;
  touch: boolean;
  titleId: string;
  testId: string;
  labels: SequenceResolverLabels;
  screen: Screen<RNText>;
  close: () => void;
}

/**
 * The dialog: `persistent`, so the backdrop does nothing, as the prototype's
 * veil; Back and Escape still close (`onRequestBack`). The chrome stays put
 * and only the body scrolls, inside a paper never taller than the window (95%
 * of it on a phone). The native Dialog closes at once, with no exit to play,
 * so a run ending with `done: null` is simply gone (no kept last screen).
 */
export function ResolverFrame(props: ResolverFrameProps): React.JSX.Element {
  const { shown, touch, titleId, testId, labels, screen, close } = props;
  const theme = useUiTheme();
  const { height } = useWindowDimensions();
  return (
    <Dialog
      open={shown}
      onClose={close}
      persistent
      onRequestBack={close}
      variant={touch ? 'bottom-sheet' : 'default'}
      size="sm"
      aria-labelledby={titleId}
      style={paperStyle(touch, height)}
      dataTestId={testId}
    >
      <View style={chromeStyle(theme)}>
        <SequenceHeader
          touch={touch}
          {...screen.header}
          closeLabel={labels.close}
          onClose={close}
          progressLabel={labels.progress}
          testId={testId}
        />
      </View>
      <DialogContent testID={`${testId}-body`} dense>
        <View style={bodyContentStyle(theme)}>{screen.body}</View>
      </DialogContent>
    </Dialog>
  );
}
