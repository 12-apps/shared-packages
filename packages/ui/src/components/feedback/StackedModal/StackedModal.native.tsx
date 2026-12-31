import * as React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text as RNText,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { Backdrop } from '../../../platform/backdrop.native';
import { claimFocus } from '../../../platform/focused-field.native';
import { useKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import { renderTextChildren } from '../../../platform/text-children';
import { OnPage } from '../../../platform/on-page.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { PortalRoot, useModalPortals } from '../../utility/Portal/PortalHost.native';
import type { DialogShape } from '../Dialog/Dialog.base';
import { dialogBackdrop, dialogKeyboardLift, dialogLook } from '../Dialog/Dialog.look.native';
import {
  PanelFrameContext,
  StackedModalActions as SharedActions,
  contentInset,
  modalAriaIds,
  resolveModalContent,
  testId,
  useUnnamedDialogWarning,
  withDefaults,
} from './StackedModal.content';
import {
  STACKED_MODAL_BAR_PADDING_UNITS,
  STACKED_MODAL_PHONE_BELOW_PX,
  STACKED_MODAL_SPINNER_PX,
  stackedPanelWidthPx,
} from './StackedModal.metrics';
import { PanelHeader } from './StackedModal.header.native';
import { ContentSkeleton } from './StackedModal.skeleton.native';
import { useCloseHandlers, useModalRole, usePanelPlace, useSkeleton } from './StackedModal.stack';
import type { StackedModalProps } from './StackedModal.types';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';
import { FieldScrollView } from '../../../platform/scroll-scope.native';

export {
  ModalStackProvider,
  ModalStackProvider as StackedModalProvider,
  useModalStack,
  useModalStack as useStackedModal,
} from './modal-stack.native';
/** The shared `StackedModalActions`, with what only the native build reads of it. */
export const StackedModalActions = Object.assign(SharedActions, { inlineLevel: seenThrough });

/**
 * THE NATIVE `StackedModal`: THE SAME STACK, ON THE PORTABLE DIALOG'S LOOK.
 *
 * Each panel is a React Native `Modal` drawn with `feedback/Dialog`'s native
 * look: the `drawer` panel at the right edge from `sm` (600px of window), the
 * `fullscreen` paper below it. The stack is the web's own
 * (`./modal-stack.core`, `./StackedModal.stack`): the same push and pop, the
 * same roles, Back at depth two and deeper, Escape and the backdrop for the top
 * panel only. A `Modal` opened later is drawn above an earlier one, so the
 * stack's z-index ladder has nothing to do here: every panel's `Modal` stays
 * mounted while it is in the stack (a background one hidden), so the order
 * the `Modal`s were opened in stays the stack's order.
 */

/** A pinned bar under the body: internal, for `UsableModal`'s footer. Not public. */
export interface StackedModalNativeProps extends StackedModalProps {
  /** Drawn under the scrolling body at every width, as `-footer`. */
  footer?: React.ReactNode;
}

function barStyle(theme: UiTheme): ViewStyle {
  return {
    flexShrink: 0,
    padding: theme.spacing(STACKED_MODAL_BAR_PADDING_UNITS),
    borderTopWidth: 1,
    borderStyle: 'solid',
    borderTopColor: theme.palette.divider,
    backgroundColor: theme.palette.background.paper,
  };
}

function LoadingOverlay({ loadingText, dataTestId }: { loadingText?: string; dataTestId?: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      testID={testId(dataTestId, 'loading-overlay')}
      style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: theme.palette.background.paper }]}
    >
      <ActivityIndicator
        testID={testId(dataTestId, 'loading-spinner')}
        size={STACKED_MODAL_SPINNER_PX}
        color={theme.palette.primary.main}
      />
      {loadingText ? (
        <RNText
          testID={testId(dataTestId, 'loading-text')}
          style={[muiTypeStyle(theme, 'body2'), { color: theme.palette.text.primary, marginTop: theme.spacing(2) }]}
        >
          {loadingText}
        </RNText>
      ) : null}
    </View>
  );
}

type ResolvedProps = StackedModalNativeProps & { modalId: string };

function usePanel(props: ResolvedProps) {
  const { open, modalId, loading, closeOnEsc, closeOnClickOutside, onClose } = props;
  const { modalRole } = useModalRole(Boolean(open), modalId);
  const showSkeleton = useSkeleton(Boolean(loading));
  const { canGoBack, isRoot } = usePanelPlace(modalId);
  const { width, height } = useWindowDimensions();
  const handlers = useCloseHandlers({ isPrimary: modalRole === 'primary', closeOnClickOutside, closeOnEsc, canGoBack, onClose });
  return { modalRole, showSkeleton, canGoBack, isRoot, width, height, ...handlers };
}

type Panel = ReturnType<typeof usePanel>;

/** Where and how the panel is drawn: its look, width, content split and a11y ids. */
function panelLayout(theme: UiTheme, props: ResolvedProps, panel: Panel) {
  const { glass, children, actions, modalId, fullScreen, maxWidth, size, panelWidth, footer } = props;
  const isMobile = panel.width < STACKED_MODAL_PHONE_BELOW_PX;
  const full = Boolean(fullScreen ?? isMobile);
  const variant: DialogShape = full ? 'fullscreen' : 'drawer';
  const look = dialogLook(theme, {
    variant, size: 'md', borderRadius: 'md', glass: Boolean(glass), glow: false, pulse: false,
  });
  const widthPx = stackedPanelWidthPx(panel.width, { role: panel.modalRole, size, maxWidth, panelWidth, fullScreen: full, windowHeight: panel.height });
  const { content, modalActions, headerActions, hasMobileActions } = resolveModalContent(children, actions, isMobile);
  const { titleId, descId } = modalAriaIds(modalId, props['aria-labelledby'], props['aria-describedby']);
  const bottomBar = hasMobileActions ? modalActions : footer;
  return { look, variant, widthPx, content, headerActions, titleId, descId, bottomBar };
}

type Layout = ReturnType<typeof panelLayout>;

/** The paper's inside: the loading veil, the header, the scrolling body and the pinned bar. */
function PanelPaper({ props, panel, layout }: { props: ResolvedProps; panel: Panel; layout: Layout }): React.JSX.Element {
  const theme = useUiTheme();
  const { onClose, navigationTitle, fillTitle, backLabel, closeLabel, hideClose, hideHeader, loadingText, gutter, fillContent, rtl, dataTestId } = props;
  const { titleId, descId, headerActions, content, bottomBar } = layout;
  const frame = React.useMemo(() => ({ gutter, fillContent }), [gutter, fillContent]);
  return (
    <PanelFrameContext.Provider value={frame}>
      {panel.showSkeleton ? <LoadingOverlay loadingText={loadingText} dataTestId={dataTestId} /> : null}
      {hideHeader && panel.isRoot ? null : (
        <PanelHeader
          titleId={titleId}
          navigationTitle={navigationTitle}
          fillTitle={fillTitle}
          canGoBack={panel.canGoBack}
          onBack={panel.handleBack}
          onClose={onClose}
          backLabel={backLabel}
          closeLabel={closeLabel}
          hideClose={hideClose}
          headerActions={headerActions}
          gutter={gutter}
          rtl={rtl}
          dataTestId={dataTestId}
        />
      )}
      <FieldScrollView nativeID={descId} testID={testId(dataTestId, 'content')} style={styles.body} contentContainerStyle={fillContent ? styles.filled : null}>
        {panel.showSkeleton ? <ContentSkeleton /> : renderTextChildren(content, muiTypeStyle(theme, 'body1'))}
      </FieldScrollView>
      {bottomBar ? (
        <View testID={testId(dataTestId, 'footer')} style={barStyle(theme)}>
          {renderTextChildren(bottomBar, muiTypeStyle(theme, 'body1'))}
        </View>
      ) : null}
    </PanelFrameContext.Provider>
  );
}

function StackedModalPanel(props: ResolvedProps): React.JSX.Element | null {
  const { open, glass, hideHeader, disableBackdrop, rtl, dataTestId } = props;
  const theme = useUiTheme();
  const panel = usePanel(props);
  const portals = useModalPortals(() => panel.handleClose({}, 'escapeKeyDown'));
  useUnnamedDialogWarning(Boolean(hideHeader) && !props['aria-labelledby']);

  // A background panel (two or more above it) stays MOUNTED, hidden: a `Modal`
  // is drawn in the order it was opened, so one unmounted and mounted again
  // on the way back would be drawn over the panels above it.
  const hidden = panel.modalRole === 'background';
  const layout = panelLayout(theme, props, panel);
  // Edge-to-edge leaves the window its full height under the keyboard: the overlay measures how much of it is
  // covered and gives that up, as `Dialog` does, so the body has less room and the pinned bar sits above it.
  const keyboard = useKeyboardOverlap();

  return (
    <Modal
      visible={Boolean(open)}
      transparent
      onRequestClose={portals.onRequestClose}
      // The Modal is the dialog: it is named by the title and described by
      // the body, as the web's paper is.
      aria-labelledby={layout.titleId}
      aria-describedby={layout.descId}
      aria-hidden={hidden || undefined}
    >
      <OverlayScope>
        <PortalRoot store={portals.store} onFocus={claimFocus}>
          <View
            pointerEvents={hidden ? 'none' : 'auto'}
            onLayout={keyboard.onLayout}
            style={[
              layout.look.overlay,
              dialogKeyboardLift(theme, layout.variant, keyboard.overlap),
              rtl ? styles.fromLeft : null,
              hidden ? styles.hidden : null,
            ]}
          >
            <Backdrop
              testID={testId(dataTestId, 'backdrop')}
              onPress={() => panel.handleClose({}, 'backdropClick')}
              style={disableBackdrop ? null : dialogBackdrop(Boolean(glass))}
            />
            <View testID={dataTestId} style={[layout.look.paper, { width: layout.widthPx, maxWidth: '100%' }, styles.paper]}>
              <OnPage><PanelPaper props={props} panel={panel} layout={layout} /></OnPage>
            </View>
          </View>
        </PortalRoot>
      </OverlayScope>
    </Modal>
  );
}

/** Internal: the panel with a pinned footer, for `UsableModal`. */
export function StackedModalWithFooter(props: StackedModalNativeProps): React.JSX.Element | null {
  // A modal with no caller-supplied id still needs a STABLE one — it keys this
  // panel's entry in the stack.
  const fallbackId = React.useId();
  const resolved = withDefaults(props) as StackedModalNativeProps;
  return <StackedModalPanel {...resolved} modalId={resolved.modalId ?? fallbackId} />;
}

export function StackedModal(props: StackedModalProps): React.JSX.Element | null {
  return <StackedModalWithFooter {...props} />;
}

(StackedModal as InlineLevel).inlineLevel = true;

export interface StackedModalContentProps extends Omit<ViewProps, 'style'> {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** The padded content wrapper callers put inside a StackedModal: 24px in, as the web's, or the panel's `gutter`. */
export function StackedModalContent({ children, style, ...rest }: StackedModalContentProps): React.JSX.Element {
  const theme = useUiTheme();
  const frame = React.useContext(PanelFrameContext);
  const { all, foot } = contentInset(frame);
  // The foot is written only where it differs: a named side would win over a caller's `paddingVertical`.
  const inset = { padding: theme.spacing(all), ...(foot === all ? {} : { paddingBottom: theme.spacing(foot) }) };
  return (
    <View style={[inset, frame.fillContent ? styles.filled : null, style]} {...rest}>
      {renderTextChildren(children, muiTypeStyle(theme, 'body1'))}
    </View>
  );
}

(StackedModalContent as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  paper: { flexDirection: 'column' },
  fromLeft: { alignItems: 'flex-start' },
  hidden: { display: 'none' },
  body: { flexGrow: 1, flexShrink: 1 },
  filled: { flexGrow: 1 },
  loading: { zIndex: 1, alignItems: 'center', justifyContent: 'center' },
});
