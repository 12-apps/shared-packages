import { roleInkCases } from './role-ink.cases';
import { linkTextStyle } from '../../components/navigation/Link/Link.native';
import { headingStyle } from '../../components/typography/Heading/Heading.native';
import { paragraphStyle } from '../../components/typography/Paragraph/Paragraph.native';
import { inkOf } from '../../components/typography/Text/Text.ink';
import type { UiTheme } from '../theme';

roleInkCases('native', (ui) => ui, (theme: UiTheme) => {
  const { mode, text, background, primary } = theme.palette;
  return {
    Text: inkOf('primary', 'main', { mode, text, paper: background.paper, page: background.default, role: primary, theme }),
    Heading: headingStyle(theme, { size: 'h2', color: 'primary', weight: 'bold', gradient: false }).color,
    Paragraph: paragraphStyle(theme, { variant: 'default', color: 'primary', size: 'md' } as Parameters<typeof paragraphStyle>[1]).color,
    Link: linkTextStyle(theme, false).color,
  };
});
