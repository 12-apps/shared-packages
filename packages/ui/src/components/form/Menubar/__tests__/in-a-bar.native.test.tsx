import { fireEvent } from '@testing-library/react';

import { describeWhatABarHolds } from './in-a-bar.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Box } from '../../../layout/Box/index.native';
import { Card } from '../../../layout/Card/index.native';
import { Text } from '../../../typography/Text/index.native';
import { Button } from '../../Button/index.native';
import { Checkbox } from '../../Checkbox/index.native';
import { Switch } from '../../Switch/index.native';
import { Menubar } from '../index.native';

describeWhatABarHolds('native', {
  Provider: UiProvider as never,
  Menubar: Menubar as never,
  Box: Box as never,
  Card: Card as never,
  Text: Text as never,
  Switch: Switch as never,
  Checkbox: Checkbox as never,
  Button: Button as never,
  hover: (node) => {
    fireEvent.pointerEnter(node);
    fireEvent.mouseEnter(node);
    return {};
  },
});
