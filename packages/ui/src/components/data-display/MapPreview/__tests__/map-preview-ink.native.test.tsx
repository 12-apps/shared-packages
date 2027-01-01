/** A map's words and marks read at the contrast the theme declares, on native (FUT-8239). */
import { mapPreviewInkCases } from './map-preview-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { MapPreview } from '../MapPreview.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

mapPreviewInkCases({ MapPreview, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
