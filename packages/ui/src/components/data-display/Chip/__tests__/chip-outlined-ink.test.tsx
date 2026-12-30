/** An outlined Chip's words and border read at the contrast the theme declares, on the web (FUT-8232). */
import { outlinedInkCases } from './chip-outlined-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { Chip } from '../Chip';
import { UiProvider } from '../../../../provider/UiProvider';

outlinedInkCases({ Chip, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
