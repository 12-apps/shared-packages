import { standingIn } from './as-page.core';
import { OnPage } from './on-page.native';

/** `asPage(Component)`: the component with its whole self on the page, for one whose root is its own paper. */
export const asPage = standingIn(OnPage);
