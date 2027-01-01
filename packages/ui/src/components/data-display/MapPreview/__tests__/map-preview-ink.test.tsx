/** A map's words and marks read at the contrast the theme declares, on the web (FUT-8239). */
import { mapPreviewInkCases } from './map-preview-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { MapPreview } from '../MapPreview';
import { UiProvider } from '../../../../provider/UiProvider';

mapPreviewInkCases({ MapPreview, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
