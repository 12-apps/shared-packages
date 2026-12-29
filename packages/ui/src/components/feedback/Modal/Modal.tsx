import Backdrop from '@mui/material/Backdrop/index.js';
import Box from '@mui/material/Box/index.js';
import MuiModal from '@mui/material/Modal/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { onPage } from '../../../platform/on-page';
import { withDefaults } from '../../../utils/withDefaults';

import { MODAL_DEFAULTS, isGlassModal } from './Modal.base';
import { MODAL_CONTENT_PADDING_UNITS, MODAL_TRANSITION_MS } from './Modal.metrics';
import { backdropSx, panelSx } from './Modal.styles';
import { transitionFor } from './Modal.transitions';
import type { ModalContentProps, ModalProps } from './Modal.types';

type ResolvedProps = ModalProps & Required<Pick<ModalProps, keyof typeof MODAL_DEFAULTS>>;

export const Modal: React.FC<ModalProps> = (props) => {
  const {
    children, variant, size, backdrop, persistent, glass, gradient, glow, pulse,
    borderRadius, onClose, open, dataTestId,
    ...rest
  } = withDefaults(props, MODAL_DEFAULTS) as ResolvedProps;

  const theme = useTheme();
  const isGlass = isGlassModal(variant, glass);

  /** A persistent modal ignores the two dismissals it did not ask for. */
  const handleClose = (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
    if (persistent && (reason === 'backdropClick' || reason === 'escapeKeyDown')) {
      return;
    }
    onClose?.();
  };

  const TransitionComponent = transitionFor(variant);

  return onPage(
    <MuiModal
      open={open}
      onClose={handleClose}
      closeAfterTransition
      BackdropComponent={backdrop ? Backdrop : undefined}
      BackdropProps={{
        timeout: MODAL_TRANSITION_MS,
        sx: backdropSx(theme, isGlass),
        // @ts-expect-error - data-testid is not part of BackdropProps type but is valid HTML
        'data-testid': dataTestId ? `${dataTestId}-backdrop` : 'modal-backdrop',
      }}
      {...rest}
    >
      <TransitionComponent in={open} timeout={MODAL_TRANSITION_MS}>
        <Box
          sx={panelSx(theme, { variant, size, borderRadius, glass, gradient, glow, pulse })}
          data-testid={dataTestId || 'modal'}
        >
          {children}
        </Box>
      </TransitionComponent>
    </MuiModal>,
  );
};

// `padding` is in spacing units; the default is applied in `sx`, where `p` reads it as one.
export const ModalContent: React.FC<ModalContentProps> = ({ children, padding, dataTestId }) => (
  <Box sx={{ p: padding ?? MODAL_CONTENT_PADDING_UNITS }} data-testid={dataTestId || 'modal-content'}>
    {children}
  </Box>
);
