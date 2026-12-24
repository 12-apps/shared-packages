import * as React from 'react';

import type { BoxButtonProps } from './BoxButton.types';
import { OnPageTheme } from '../../../provider/PageTheme';
import { fixedElement } from '../fixed-element';

const BACKGROUNDS = ['background', 'backgroundColor', 'bgcolor'];

/** Whether the browser's own button face shows: a background the caller states takes its place, and a list or a function may state one. */
const showsItsFace = ({ bg, tint, sx = {}, style = {} }: BoxButtonProps): boolean =>
  bg === undefined && tint === undefined && typeof sx === 'object' && sx !== null && !Array.isArray(sx) && !BACKGROUNDS.some((key) => key in sx || key in style);

/**
 * The layout `Box` as a `<button>`: the browser's own button, with nothing
 * reset and no look added. Without a `type` it submits its form, as any
 * `<button>` does. For a list row that is one button, use `RowButton`.
 */
export const BoxButton: React.ForwardRefExoticComponent<BoxButtonProps & React.RefAttributes<HTMLButtonElement>> = React.forwardRef(
  (props: BoxButtonProps, ref: React.Ref<HTMLButtonElement>) => (
    <OnPageTheme paper={showsItsFace(props)}>{fixedElement('button', props, ref)}</OnPageTheme>
  ),
);

BoxButton.displayName = 'BoxButton';
