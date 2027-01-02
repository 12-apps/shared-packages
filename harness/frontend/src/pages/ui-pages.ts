import type { HarnessPage } from './registry';

import { PwaInstallPromptPage } from './pwa-install-prompt';
import { UiDialogPlacementPage } from './ui-dialog-placement';
import { UiDraggablePage } from './ui-draggable';
import { UiElementBoxesPage } from './ui-element-boxes';
import { UiLayoutPiecesPage } from './ui-layout-pieces';
import { UiQrCameraPage } from './ui-qr-camera';

/**
 * `@12-apps/ui`'s pages, as two exports the registry names (FUT-7895).
 *
 * The same move `auth-pages.ts` and `payments-pages.ts` make, for the same
 * reason: one more entry pushed `registry.ts` past the 400-line file cap.
 */

/** Everything these pages share. */
const UI_PAGE = {
  pkg: '@12-apps/ui',
  group: 'storefront',
} as const;

export const UI_PAGES: readonly HarnessPage[] = [
  {
    ...UI_PAGE,
    slug: 'pwa-install-prompt',
    title: 'Install prompt',
    Component: PwaInstallPromptPage,
  },
  // @12-apps/ui's portable layout pieces (FUT-6991), from the web build; the
  // native harness renders the same ones from the native build.
  {
    ...UI_PAGE,
    slug: 'ui-layout-pieces',
    title: 'Layout pieces',
    Component: UiLayoutPiecesPage,
  },
  // @12-apps/ui's button, form, input and image boxes (FUT-7895), from the web
  // build; the native harness draws the same form from the native build.
  {
    ...UI_PAGE,
    slug: 'ui-element-boxes',
    title: 'Element boxes',
    Component: UiElementBoxesPage,
  },
  // `Dialog`'s placement by width (FUT-9457), from its own subpath; the native
  // harness draws it at `?view=dialog-placement`.
  {
    ...UI_PAGE,
    slug: 'ui-dialog-placement',
    title: 'Dialog placement',
    Component: UiDialogPlacementPage,
  },
  // `Draggable` (FUT-9324), dragged by a real mouse and finger; the native
  // harness draws it at `?view=draggable`.
  {
    ...UI_PAGE,
    slug: 'ui-draggable',
    title: 'Draggable',
    Component: UiDraggablePage,
  },
];

/**
 * The QR camera (FUT-6993), from the web build; the native harness renders the
 * same component from the native build, over expo-camera. On its own because
 * the nav lists the media player before it.
 */
export const UI_QR_CAMERA_PAGE: HarnessPage = {
  ...UI_PAGE,
  slug: 'ui-qr-camera',
  title: 'QR camera',
  Component: UiQrCameraPage,
};
