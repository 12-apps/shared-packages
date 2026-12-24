import * as React from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { claimFocus } from '../../../platform/focused-field.native';
<<<<<<< HEAD
import { OverlayScope } from '../../../platform/overlay-scope.native';
=======
import { PaperHugsContext } from '../../../platform/paper-hug.native';
import { NoRefreshScope } from '../../../platform/refresh-scope.native';
>>>>>>> origin/main
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { useKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import { PortalRoot, useModalPortals } from '../../utility/Portal/PortalHost.native';
import { dialogBackdrop, dialogKeyboardLift, dialogLook, dialogSheetGrip } from '../Dialog/Dialog.look.native';
import { DialogContent, DialogHeader, DialogTitledContext } from '../Dialog/DialogParts.native';
import { ModalStackProvider, useInModalStack } from '../StackedModal/modal-stack.native';
import { StackedModalWithFooter } from '../StackedModal/StackedModal.native';
import { hasFooter } from './has-footer';
import { STACKED_MODAL_PHONE_BELOW_PX } from '../StackedModal/StackedModal.metrics';
import { surfaceFor, useOpenedSurface } from './UsableModal.surface';
import type { UsableModalProps, UsableModalSurfaceProps } from './UsableModal.types';
import type { InlineLevel } from '../../../platform/inline-level';

export { SURFACE_EXIT_MS } from './UsableModal.surface';

/** The footer bar's inset: the web's `px: 3, py: 2`. */
const FOOTER_PADDING_UNITS = { horizontal: 3, vertical: 2 } as const;
/** The body's inset on the panel: the web's `p: 3`. */
const BODY_PADDING_UNITS = 3;

function footerStyle(theme: UiTheme) {
  return {
    paddingHorizontal: theme.spacing(FOOTER_PADDING_UNITS.horizontal),
    paddingVertical: theme.spacing(FOOTER_PADDING_UNITS.vertical),
    borderTopWidth: 1,
    borderStyle: 'solid' as const,
    borderTopColor: theme.palette.divider,
    backgroundColor: theme.palette.background.paper,
    flexShrink: 0,
  };
}

/**
 * The phone's surface: the edge-to-edge bottom sheet with a grip that
 * `feedback/Dialog`'s `side-panel` draws below 900px (FUT-6980, ADR 0369), with
 * that variant's own look (`dialogLook` `sheet`, `dialogSheetGrip`) and slots.
 * Not `<Dialog variant="side-panel">` itself: that one re-reads the window, and
 * a sheet held open while the window widens (or `layout="sheet"` on a wide
 * window) must stay a sheet, as the web's bottom `Sheet` does. The title names
 * it and carries the ✕; the body scrolls above the pinned footer.
 */
function UsableModalSheet({ open, onClose, title, children, footer, closeLabel, dataTestId }: UsableModalSurfaceProps): React.JSX.Element {
  const theme = useUiTheme();
  const look = dialogLook(theme, { variant: 'sheet', size: 'md', borderRadius: 'lg', glass: false, glow: false, pulse: false });
  const keyboard = useKeyboardOverlap();
  const portals = useModalPortals(onClose);
  return (
    // The Modal is the dialog: named by the sheet's title, as the web sheet is.
    <Modal visible={open} transparent onRequestClose={portals.onRequestClose} aria-label={title}>
      <OverlayScope>
        <PortalRoot store={portals.store} onFocus={claimFocus}>
          <View style={[look.overlay, dialogKeyboardLift(theme, 'sheet', keyboard.overlap)]} onLayout={keyboard.onLayout}>
            <Pressable
              aria-hidden
              tabIndex={-1}
              testID={dataTestId ? `${dataTestId}-backdrop` : undefined}
              onPress={onClose}
              style={[StyleSheet.absoluteFill, dialogBackdrop(false)]}
            />
            <View testID={dataTestId} style={look.paper}>
              <View aria-hidden testID={dataTestId ? `${dataTestId}-grip` : undefined} style={dialogSheetGrip(theme)} />
              <DialogTitledContext.Provider value>
                <DialogHeader title={title} closeLabel={closeLabel} onClose={onClose} dataTestId={dataTestId} />
                <PaperHugsContext.Provider value>
                  <DialogContent>{children}</DialogContent>
                </PaperHugsContext.Provider>
              </DialogTitledContext.Provider>
              {hasFooter(footer) ? (
                <View testID={dataTestId ? `${dataTestId}-footer` : undefined} style={footerStyle(theme)}>
                  {renderTextChildren(footer, muiTypeStyle(theme, 'body1'))}
                </View>
              ) : null}
            </View>
          </View>
        </PortalRoot>
      </OverlayScope>
    </Modal>
  );
}

/**
 * The computer's surface: a native `StackedModal`, joined to the host's stack
 * when there is one, else a stack of its own. The footer is pinned under the
 * body, not handed to `actions`, which sit in the header from `sm` up.
 */
function UsableModalStacked(props: UsableModalSurfaceProps): React.JSX.Element {
  const inStack = useInModalStack();
  const theme = useUiTheme();
  const { open, onClose, title, children, footer, closeLabel, backLabel, size, panelWidth, dataTestId } = props;
  const panel = (
    <StackedModalWithFooter
      open={open}
      onClose={onClose}
      navigationTitle={title}
      closeLabel={closeLabel}
      backLabel={backLabel}
      size={size}
      panelWidth={panelWidth}
      dataTestId={dataTestId}
      footer={hasFooter(footer) ? footer : undefined}
    >
      <View style={{ padding: theme.spacing(BODY_PADDING_UNITS) }}>
        {renderTextChildren(children, muiTypeStyle(theme, 'body1'))}
      </View>
    </StackedModalWithFooter>
  );
  return inStack ? panel : <ModalStackProvider>{panel}</ModalStackProvider>;
}

/**
 * THE NATIVE `UsableModal`: a bottom sheet below the theme's `sm` (600px of
 * window) and a stacked panel from `sm`, behind the web's API (ADR 0482). The
 * surface is read from `useWindowDimensions()` when the modal opens and held
 * until it closes, with the web's own hook (`./UsableModal.surface`). Both
 * surfaces are imported directly: Metro bundles one file, so there is no chunk
 * to load lazily.
 */
export function UsableModal({ layout = 'auto', ...props }: UsableModalProps): React.JSX.Element | null {
  const { width } = useWindowDimensions();
  const surface = useOpenedSurface(props.open, surfaceFor(layout, width < STACKED_MODAL_PHONE_BELOW_PX));
  if (surface === null) return null;
  return surface === 'sheet' ? <UsableModalSheet {...props} /> : <UsableModalStacked {...props} />;
}

(UsableModal as InlineLevel).inlineLevel = true;
