/// <reference types="vite/client" />
import { withEmotionCache } from '@emotion/react';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import * as React from 'react';
import { vi } from 'vitest';

import entries from '../../../entries.json';
import { everyPartKeepsItsWords, exportedParts, type Written } from './words-around.parts';

const written = vi.hoisted((): Written => ({ as: undefined }));
vi.mock('react/jsx-dev-runtime', async (original) => {
  const real = await original<{ jsxDEV: (...of: unknown[]) => React.ReactElement }>();
  return {
    ...real,
    jsxDEV: (type: unknown, props: unknown, key: React.Key | undefined, many: unknown, source: { fileName?: string } | undefined, self: unknown) => {
      const element = real.jsxDEV(type, props, key, many, source, self);
      return /\.stories\.|\/__stories__\/|\.samples\.|\.fixtures\./.test(source?.fileName ?? '') && written.as ? written.as(element, type, key) : element;
    },
  };
});

const modules = import.meta.glob<object>(['/src/**/*.{ts,tsx}', '!/src/**/*.{test,stories}.*', '!/src/**/*.native.*']);
const stories = {
  ...import.meta.glob<object>(['/src/**/*.stories.tsx', '!/src/**/*.test.stories.tsx', '!/src/**/*native*']),
  '/src/platform/__tests__/words-around.parts.samples.tsx': () => import('./words-around.parts.samples'),
  '/src/platform/__tests__/words-around.parts.web.samples.tsx': () => import('./words-around.parts.web.samples'),
};
const theme = createTheme();
/** What jsdom has none of: it watches, and sees nothing. */
class Watcher { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): [] { return []; } }
vi.stubGlobal('ResizeObserver', Watcher);
vi.stubGlobal('IntersectionObserver', Watcher);
/** jsdom measures no range, and a day's ruler asks for one while it draws. */
Object.assign(Range.prototype, { getBoundingClientRect: () => new DOMRect() });

/** The styles are read in the class names, which are made of them. jsdom would read every rule again for each story, and take minutes. */
const Unwritten = withEmotionCache<React.PropsWithChildren, never>(({ children }, cache) => {
  cache.sheet.insert = () => undefined;
  return <>{children}</>;
});

everyPartKeepsItsWords({
  written,
  parts: await exportedParts(entries, modules),
  stories,
  frame: (children) => <Unwritten><ThemeProvider theme={theme}>{children}</ThemeProvider></Unwritten>,
  elsewhere: { Banner: '/src/platform/__tests__/words-around.parts.samples.tsx' },
  wordless: ['AppleIcon', 'FacebookIcon', 'GoogleIcon', 'GlyphIcon', 'InkedIcon', 'BoxImage', 'Image', 'LazyImage', 'Drawing', 'DropIndicator', 'MenubarSeparator', 'CommandSeparator', 'SheetOverlay', 'QRCode', 'HeaderActions', 'CardKebab', 'CarouselArrows', 'CarouselIndicators', 'CarouselThumbnails', 'MediaStage', 'StageImage', 'StageVideo', 'StageEmbed', 'VideoEmbed', 'HtmlFrame', 'QrCamera', 'Dashboard.Spacer', 'RichTextEditor', 'ChartLegend', 'ChartTooltip', 'ChartContainer', 'ColumnsMenu'],
  notDrawn: {},
  failing: {},
  letsThrough: ['AccordionActions', 'AccordionDetails', 'AccordionSummary', 'AnimatedIcon', 'AppFrame', 'AppFrame.Column', 'AppFrame.Main', 'AppFrame.Row', 'AspectRatio', 'AsyncStateContainer', 'AvatarGroup', 'Badge', 'Banner', 'Box', 'BoxButton', 'BoxForm', 'BoxLink', 'CardActions', 'CardActionsProvider', 'CardContent', 'CardGrid', 'ChartContainer', 'ChoiceRow', 'Code', 'Collapsible', 'CollapsibleContent', 'CollapsibleTrigger', 'Columns', 'Container', 'ContextMenu', 'CornerSeal', 'Dashboard', 'Dashboard.Action', 'Dashboard.Body', 'Dashboard.Filters', 'Dashboard.Header', 'DataViewsCopyProvider', 'DragContainerProvider', 'Draggable', 'DrawerContent', 'DrawerHeader', 'Form', 'FormContainer', 'FormControl', 'FormField', 'FormHoldProvider', 'FormLabel', 'FormMessage', 'Heading', 'HoverCard', 'InfiniteScroll', 'InkedIcon', 'InlineText', 'InteractiveTooltip', 'KeepTogether', 'Label', 'Link', 'List', 'List.Cell', 'List.Item', 'ListCardGroup', 'MediaStage', 'ModalStackProvider', 'NavigationProvider', 'Paragraph', 'PortalHost', 'PullRefresh', 'Resizable', 'RowButton', 'Screen', 'ScrollArea', 'SectionOnboarding', 'Separator', 'SettingGrid', 'SettingsLayout', 'SheetContent', 'SheetFooter', 'SidebarContent', 'SidebarFooter', 'SidebarHeader', 'SonnerProvider', 'Stack', 'StackedModalContent', 'StorageProvider', 'TableFilter', 'TableFilter.Layout', 'TableFilter.Main', 'TableFilter.Section', 'Text', 'ThemeScope', 'ToastFrame', 'ToastLane', 'ToastLayer', 'ToastProvider', 'Tooltip', 'Transition', 'UiProvider', 'VisuallyHidden'],
});
