import * as React from 'react';

import { HolderTypeContext, type HolderType } from './holder-type.native';
import { muiTypeStyle } from '../tokens/mui-type';
import type { UiTheme } from '../tokens/theme';

/**
 * The type and ink of a notice's words (`Alert`), for a link in it that says it
 * inherits them. Apart from `HolderTypeContext`, which every `InlineText`
 * reads: one in a notice keeps the look it has.
 */
export const NoticeTypeContext = React.createContext<HolderType | null>(null);

/** The type a web element would inherit here: the notice's or the box's around, else the page's body. */
export function useInheritedType(theme: UiTheme): HolderType {
  const notice = React.useContext(NoticeTypeContext);
  const holder = React.useContext(HolderTypeContext);
  const around = notice ?? holder;
  if (around !== null) return around;
  const body = muiTypeStyle(theme, 'body1');
  return { style: { ...body, fontSize: body.fontSize ?? 0, color: theme.palette.text.primary }, maxFontScale: undefined };
}
