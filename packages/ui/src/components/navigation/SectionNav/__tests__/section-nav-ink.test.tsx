/** The web `SectionNav` reads at the number its theme declares on every surface that paints itself (FUT-8241). */
import { barDraws } from './section-nav-ink.cases';
import { actingRail, ICON, rail } from './section-nav-menus.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { SectionNav } from '../SectionNav';
import { RaisedActionButton } from '../SectionNav.primary';

const act = (): void => undefined;

readsEverywhere(webShell, {
  ...barDraws(SectionNav, ICON),
  rail: rail(),
  'compact rail': rail({ compact: true }),
  'acting rail': actingRail,
  'raised alone': <RaisedActionButton label="Alone" icon={ICON} onClick={act} captioned />,
  'raised alone, dimmed': <RaisedActionButton label="Not now" icon={ICON} onClick={act} captioned dimmed />,
  'off, raised alone, disabled': <RaisedActionButton label="Never" icon={ICON} onClick={act} captioned disabled />,
});
