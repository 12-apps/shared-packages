import { Platform, type PressableProps } from 'react-native';

import { useLinkAddress } from '../../navigation/Link/Link.address';
import { isRouterClick } from '../../navigation/Link/Link.helpers';
import { isOpenable } from '../../navigation/Link/Link.safe';
import { useMove } from '../../navigation/Link/useMove.native';

/** Whether `useLinkPress` takes `to` out of the app. Whoever calls it is drawn in a `OneLink`, as `to` can change. */
export const leavesApp = (to: string): boolean => !isOpenable(to);

/**
 * What makes a pressable of the settings area a link to `to`, moved through the
 * host's `NavigationProvider`. An address a link may not open (`javascript:`)
 * leaves it inert, as in `Link`.
 */
export function useLinkPress(to: string): PressableProps {
  const external = leavesApp(to);
  const { inert, href } = useLinkAddress(to, { external, disabled: false });
  const move = useMove({ external });
  return {
    role: 'link',
    disabled: inert,
    onPress: (event) => {
      if (!isRouterClick(event)) return;
      event.preventDefault();
      move(to, external);
    },
    // react-native-web draws a pressable with an address as an anchor; a device has none to show.
    ...(Platform.OS === 'web' && href !== undefined ? { href } : {}),
  };
}
