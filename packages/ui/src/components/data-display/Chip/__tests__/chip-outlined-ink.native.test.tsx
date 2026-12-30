/** An outlined Chip's words and border read at the contrast the theme declares, on native (FUT-8232). */
import { outlinedInkCases } from './chip-outlined-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { Chip } from '../Chip.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

outlinedInkCases({ Chip, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });
