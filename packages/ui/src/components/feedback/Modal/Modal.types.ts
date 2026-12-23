import type { ModalProps as MuiModalProps } from '@mui/material/Modal/index.js';

import type { ModalBaseProps, ModalContentBaseProps } from './Modal.base';

export type { ModalBorderRadius, ModalSize, ModalVariant } from './Modal.base';

/**
 * The web `Modal`: the shared contract over MUI's `Modal` props. The contract
 * wins every name it shares with MUI (`open`, `children`, `onClose`), which is
 * how `onClose` stays a no-argument callback.
 */
export interface ModalProps extends Omit<MuiModalProps, 'children' | keyof ModalBaseProps>, ModalBaseProps {}

export type ModalContentProps = ModalContentBaseProps;
