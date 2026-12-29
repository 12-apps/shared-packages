import * as React from 'react';
import { Modal, type ModalProps } from 'react-native';

import { OnPage } from './on-page.native';
import { CutByModalContext } from '../components/utility/Portal/portal-store.native';

/**
 * React Native's `Modal` for a library modal with no portal host of its own. A
 * context passes through a `Modal`, so one opened from inside a modal that has a
 * host would send a notice written in it to that host, under this window.
 */
export function HostlessModal({ children, ...props }: ModalProps): React.JSX.Element {
  return (
    <Modal {...props}>
      <CutByModalContext.Provider value={false}>
        <OnPage>{children}</OnPage>
      </CutByModalContext.Provider>
    </Modal>
  );
}
