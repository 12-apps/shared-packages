import * as React from 'react';
import { Modal, type ModalProps } from 'react-native';

import { OnPage } from './on-page.native';
import { CutByModalContext } from '../components/utility/Portal/portal-store.native';
import { AppFrameEndGutter } from '../components/layout/AppFrame/app-frame-end-gutter.native';

/**
 * React Native's `Modal` for a library modal with no portal host of its own. A
 * context passes through a `Modal`, so one opened from inside a modal that has a
 * host would send a notice written in it to that host, under this window; and a
 * `bleed="end"` box in it would run out through the `AppFrame.Main` it was
 * opened from, where the web's custom property does not reach (FUT-9273).
 */
export function HostlessModal({ children, ...props }: ModalProps): React.JSX.Element {
  return (
    <Modal {...props}>
      <CutByModalContext.Provider value={false}>
        <AppFrameEndGutter.Provider value={null}>
          <OnPage>{children}</OnPage>
        </AppFrameEndGutter.Provider>
      </CutByModalContext.Provider>
    </Modal>
  );
}
