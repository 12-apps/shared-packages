import Modal from '@mui/material/Modal/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { OnPageTheme } from '../../../provider/PageTheme';
import { stackedOverlayZIndex } from '../../../tokens/layers';
import type { EscapeKeyOptions, TopLayerBaseProps } from './TopLayer.base';
import { TOP_LAYER_ABOVE_STACKED_OVERLAY } from './TopLayer.metrics';

export type { EscapeKeyOptions, Focusable, TopLayerBaseProps } from './TopLayer.base';

/** The web `TopLayer`: the shared contract, nothing more. */
export type TopLayerProps = TopLayerBaseProps;

/** A key that landed inside a dialog. */
function insideDialog(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"]') !== null;
}

/**
 * Escape, heard before anything under it: caught on the way DOWN (capture) at
 * the window and consumed, so a host modal the caller sits inside does not
 * close on the same keypress. The handler is held, not depended on: a host's
 * `onEscape` is a fresh function on every render.
 */
export function useEscapeKey(onEscape: () => void, { active, ignoreInsideDialog = false }: EscapeKeyOptions): void {
  const handler = React.useRef(onEscape);
  handler.current = onEscape;
  React.useEffect(() => {
    if (!active) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (ignoreInsideDialog && insideDialog(event.target)) return;
      event.stopPropagation();
      handler.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, ignoreInsideDialog]);
}

/** Escape inside the layer, left to the layer's own controls: it goes no further, to nothing under it. */
function keepEscapeInLayer(event: React.KeyboardEvent): void {
  if (event.key === 'Escape') event.stopPropagation();
}

/**
 * A full-screen layer above everything — every `StackedModal` panel, every
 * held sheet and the menus they open (`stackedOverlayZIndex` plus one stack
 * step). Portalled to `document.body`, so no ancestor's `transform`, `filter`
 * or container query can clip or re-anchor it. A modal dialog named by
 * `label`; the focus lands on `initialFocusRef` (else on the layer); Escape is
 * consumed and closes it.
 *
 * It is an MUI `Modal` (no backdrop, no Escape of its own), so MUI's modal
 * manager counts it as the TOP modal: a `StackedModal` panel's focus trap
 * under it stands down instead of pulling the focus back, and its Escape
 * handling, which acts for the top modal only, leaves the key alone. With
 * `closeOnEscape={false}` the layer still keeps Escape from everything under it.
 *
 * For a surface that must cover the screen whatever opened it — a camera
 * viewfinder over a sheet. It draws no paper, no veil and no chrome: the
 * caller's children fill it.
 */
export function TopLayer({
  open,
  onClose,
  label,
  children,
  initialFocusRef,
  closeOnEscape = true,
  dataTestId,
}: TopLayerProps): React.JSX.Element | null {
  const theme = useTheme();
  useEscapeKey(onClose, { active: open && closeOnEscape });
  // On the layer's own mount, not in an effect: the `Modal` portals its
  // children a pass after the layer renders, so an effect would find nothing
  // to focus. Children's refs are attached before their parent's, so the way
  // out is there, and the `Modal`'s own trap finds the focus already inside.
  const focusOnMount = React.useCallback(
    (layer: HTMLDivElement | null) => {
      if (layer) (initialFocusRef?.current ?? layer).focus();
    },
    [initialFocusRef],
  );
  const zIndex = stackedOverlayZIndex(theme) + TOP_LAYER_ABOVE_STACKED_OVERLAY;

  if (!open) return null;
  return (
    <Modal open hideBackdrop disableEscapeKeyDown onKeyDown={keepEscapeInLayer} style={{ zIndex }}>
      <div
        ref={focusOnMount}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        data-testid={dataTestId}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex,
          display: 'flex',
          flexDirection: 'column',
          outline: 'none',
        }}
      >
        <OnPageTheme>{children}</OnPageTheme>
      </div>
    </Modal>
  );
}
