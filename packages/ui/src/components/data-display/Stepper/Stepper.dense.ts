import { DENSE_CONNECTOR, DENSE_FONT_SIZE, DENSE_LINE_HEIGHT } from './Stepper.metrics';

/**
 * What `dense` writes on the web. It fits a card whose width does not follow the
 * text size, so these are px, not rem: a larger browser font would push the last
 * step out of the card.
 */

/** Every word in the row. */
export const DENSE_WORDS = {
  '& .MuiTypography-root': { fontSize: `${DENSE_FONT_SIZE}px`, lineHeight: DENSE_LINE_HEIGHT },
};

/** The connector: its side margins, and the shortest dash it is squeezed to. */
export const DENSE_DASH = {
  marginLeft: `${DENSE_CONNECTOR}px`,
  marginRight: `${DENSE_CONNECTOR}px`,
  minWidth: `${DENSE_CONNECTOR}px`,
};
