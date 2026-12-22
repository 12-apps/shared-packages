import * as React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { FloatingList, InlineList } from './FieldList.native';
import type { FieldWithListProps } from './FieldWithList.types.native';
import { useListDismiss } from './use-list-dismiss.native';
import { useAnnouncement } from '../../../platform/announce.native';
import { PortalContext } from '../../utility/Portal/portal-store.native';
import { Portal } from '../../utility/Portal/Portal.native';

/**
 * What the list says, for the platforms where the focus staying in the field
 * keeps it from being read: iOS is told outright, Android has a live region
 * nobody sees. A browser follows `aria-activedescendant`.
 */
function Spoken({ text }: { text: string }): React.JSX.Element | null {
  useAnnouncement(text, 'polite');
  if (Platform.OS !== 'android') return null;
  return (
    <View accessibilityLiveRegion="polite" style={styles.unseen}>
      <Text>{text}</Text>
    </View>
  );
}

/**
 * A FIELD BEING TYPED IN, AND THE LIST IT OFFERS.
 *
 * The list is drawn by the nearest `PortalHost`, over all of the page and cut
 * by none of it, and follows the field. The focus, and with it the keyboard,
 * stays in the field: rows are picked by touch, or by the keys the field hears.
 * What the rows are and when the list is open are the caller's.
 */
export function FieldWithList({ children, open, onDismiss, spoken, ...list }: FieldWithListProps): React.JSX.Element {
  const field = React.useRef<View>(null);
  const hosted = React.useContext(PortalContext) !== null;
  const { onTouchStart, escapeKeys } = useListDismiss(open, onDismiss);
  return (
    <View {...escapeKeys}>
      <View ref={field} collapsable={false} onTouchStart={onTouchStart}>
        {children}
      </View>
      <Spoken text={open ? spoken : ''} />
      {open ? (
        <Portal>
          {hosted ? (
            <FloatingList {...list} field={field} onTouchStart={onTouchStart} />
          ) : (
            <InlineList {...list} onTouchStart={onTouchStart} />
          )}
        </Portal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Clipped to a point rather than transparent: TalkBack skips a view with no opacity.
  unseen: { position: 'absolute', width: 1, height: 1, overflow: 'hidden' },
});
