import * as React from 'react';
import { Modal as RNModal, type ModalProps } from 'react-native';

import { offCard } from '../provider/card-ink';

/** React Native's `Modal`, off the card it was opened from: it keeps React's context, not the card's ground. */
export const Modal = (props: ModalProps): React.JSX.Element => <RNModal {...props}>{offCard(props.children)}</RNModal>;
