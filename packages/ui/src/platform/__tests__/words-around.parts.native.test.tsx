/// <reference types="vite/client" />
import * as React from 'react';
import { vi } from 'vitest';

import entries from '../../../entries.native.json';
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

const modules = import.meta.glob<object>(['/src/**/*.{ts,tsx}', '!/src/**/*.{test,stories}.*']);
const stories = {
  ...import.meta.glob<object>(['/src/**/*.stories.tsx', '!/src/**/*.test.stories.tsx']),
  '/src/platform/__tests__/words-around.parts.samples.tsx': () => import('./words-around.parts.samples'),
};
vi.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [null, vi.fn()] }));
vi.mock('react-native-webview', () => ({ WebView: () => null }));

// By path, not an import: the file is outside what `tsconfig.native.test.json` checks.
const [preview] = Object.values(import.meta.glob<{ default: { decorators?: unknown } }>('/.storybook-native/preview.tsx', { eager: true }));
const inThePreview = [preview?.default.decorators].flat()[0] as (Story: () => React.ReactElement, context: object) => React.ReactElement;

everyPartKeepsItsWords({
  written,
  parts: await exportedParts(entries, modules),
  stories,
  frame: (children) => inThePreview(() => children, { globals: {} }),
  elsewhere: { Banner: '/src/platform/__tests__/words-around.parts.samples.tsx' },
  wordless: ['AppleIcon', 'FacebookIcon', 'GoogleIcon', 'GlyphIcon', 'InkedIcon', 'BoxImage', 'Image', 'LazyImage', 'Drawing', 'DropIndicator', 'MenubarSeparator', 'CommandSeparator', 'SheetOverlay', 'QRCode', 'HeaderActions', 'CardKebab', 'CarouselArrows', 'CarouselIndicators', 'CarouselThumbnails', 'MediaStage', 'StageImage', 'StageVideo', 'StageEmbed', 'VideoEmbed', 'HtmlFrame', 'QrCamera', 'Dashboard.Spacer', 'RichTextEditor', 'ChartLegend', 'ChartTooltip'],
  notDrawn: {},
  failing: {
    'Dashboard.stories.tsx FullComposition': 'writes Dashboard.Filters, which native has not',
    'Dashboard.stories.tsx OrderIndependent': 'writes Dashboard.Filters, which native has not',
  },
  letsThrough: ['AccordionActions', 'AccordionDetails', 'AccordionSummary', 'AddressServicesProvider', 'AnimatedIcon', 'AppFrame', 'AppFrame.Column', 'AppFrame.Main', 'AppFrame.Row', 'AspectRatio', 'AsyncStateContainer', 'AvatarGroup', 'Badge', 'Banner', 'Box', 'BoxButton', 'BoxForm', 'BoxLink', 'CardActions', 'CardActionsProvider', 'CardContent', 'CardGrid', 'ChoiceRow', 'Code', 'Collapsible', 'CollapsibleContent', 'Columns', 'Container', 'ContextMenu', 'CornerSeal', 'Dashboard', 'Dashboard.Action', 'Dashboard.Body', 'Dashboard.Header', 'DataViewsCopyProvider', 'DragContainerProvider', 'Draggable', 'DrawerContent', 'DrawerHeader', 'Form', 'FormContainer', 'FormControl', 'FormField', 'FormHoldProvider', 'FormLabel', 'FormMessage', 'Heading', 'HoverCard', 'InfiniteScroll', 'InkedIcon', 'InlineText', 'InteractiveTooltip', 'KeepTogether', 'Label', 'Link', 'List', 'List.Cell', 'List.Item', 'ListCardGroup', 'MediaStage', 'ModalContent', 'ModalStackProvider', 'NavigationProvider', 'Paragraph', 'PortalHost', 'PullRefresh', 'Resizable', 'RowButton', 'Screen', 'ScrollArea', 'SectionOnboarding', 'Separator', 'SettingGrid', 'SettingsLayout', 'SidebarContent', 'SidebarFooter', 'SidebarHeader', 'SonnerProvider', 'Stack', 'StackedModalContent', 'StorageProvider', 'TableFilter', 'TableFilter.Layout', 'TableFilter.Main', 'TableFilter.Section', 'Text', 'ThemeScope', 'ToastFrame', 'ToastLane', 'ToastLayer', 'ToastProvider', 'Tooltip', 'Transition', 'TutorialTarget', 'UiProvider', 'VisuallyHidden'],
});
