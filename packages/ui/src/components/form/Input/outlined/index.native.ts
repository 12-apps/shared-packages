import type * as React from 'react';
import type { TextInput } from 'react-native';

import { Input as NativeInput } from '../Input.native';
import type { InputProps as GenericInputProps, InputVariant } from '../Input.types.native';

/** The web entry's own three variants: `filled` and `underline` are a type error on both renderers. */
export type OutlinedInputVariant = Extract<InputVariant, 'outlined' | 'glass' | 'gradient'>;

export type InputProps = Omit<GenericInputProps, 'variant'> & { variant?: OutlinedInputVariant };

/**
 * `@12-apps/ui/form/Input/outlined` on React Native: the native `Input`, held to
 * the outlined family. The web splits the entry to leave two MUI inputs out of
 * the bundle; the native field has one body for every variant, so there is
 * nothing to leave out and the two entries are one component.
 */
export const Input: React.ForwardRefExoticComponent<InputProps & React.RefAttributes<TextInput>> = NativeInput;

export type { InputSize } from '../Input.types.native';
