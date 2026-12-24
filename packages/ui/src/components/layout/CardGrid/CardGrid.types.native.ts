import type { CardGridBaseProps } from "./CardGrid.base";

/** What the native `CardGrid` takes: the shared props, and the name of the row that scrolls. */
export interface CardGridProps extends CardGridBaseProps {
  /**
   * `"scroll"` only: the row's accessible name in a browser, where the row
   * itself takes focus. Defaults to "Items"; a pt-BR host passes
   * `UI_LABELS['pt-BR'].cardGrid?.scroll`, or better, what the cards are.
   */
  scrollLabel?: string;
}
