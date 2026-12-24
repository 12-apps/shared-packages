import { render, screen } from '@testing-library/react';
import * as React from 'react';
import Svg, { Path } from 'react-native-svg';
import { describe, expect, it } from 'vitest';

import { Badge } from '../../components/data-display/Badge/Badge.native';
import { Chip } from '../../components/data-display/Chip/Chip.native';
import { Button } from '../../components/form/Button/Button.native';
import { Tabs } from '../../components/navigation/Tabs/Tabs.native';
import { decomposeColor } from '../../tokens/color';
import { UiProvider } from '../UiProvider.native';

/** An svg the package did not draw, painting in `currentColor` as icon sets do. */
const Foreign = ({ color }: { color?: string }) => (
  <Svg testID="foreign" color={color}>
    <Path d="M0 0h24v24H0z" fill="currentColor" />
  </Svg>
);

const inkOf = (id: string) => getComputedStyle(screen.getByTestId(id)).color;

const HOSTS: Record<string, (icon: React.ReactElement) => { node: React.ReactElement; label: string }> = {
  Button: (icon) => ({ node: <Button icon={icon}>label</Button>, label: 'label' }),
  Chip: (icon) => ({ node: <Chip variant="filled" color="primary" icon={icon} label="label" />, label: 'label' }),
  Badge: (icon) => ({ node: <Badge variant="default" color="primary" icon={icon} badgeContent="label" />, label: 'label' }),
  Tabs: (icon) => ({
    node: <Tabs variant="pills" closeTabLabel="close" value="a" onChange={() => undefined} items={[{ id: 'a', label: 'label', icon, content: null }]} />,
    label: 'label',
  }),
};

describe.each(Object.keys(HOSTS))('an icon on a filled native %s', (name) => {
  const show = (icon: React.ReactElement) => {
    const { node, label } = HOSTS[name]!(icon);
    render(<UiProvider>{node}</UiProvider>);
    return getComputedStyle(screen.getByText(label)).color;
  };

  it('writes in the ink of the label when it states no colour, an svg inside a component included', () => {
    const label = show(<Foreign />);
    expect(inkOf('foreign')).toBe(label);
    expect(label).not.toBe('rgb(0, 0, 0)');
  });

  it('is handed the ink as a prop when it is an svg itself, which is what a device reads', () => {
    const label = show(
      <Svg testID="own">
        <Path d="M0 0h24v24H0z" fill="currentColor" />
      </Svg>,
    );
    const handed = screen.getByTestId('own').getAttribute('color');
    expect(handed && decomposeColor(handed)).toEqual(decomposeColor(label));
  });

  it('keeps a colour of its own', () => {
    show(<Foreign color="rgb(1, 2, 3)" />);
    expect(screen.getByTestId('foreign').getAttribute('color')).toBe('rgb(1, 2, 3)');
  });
});
