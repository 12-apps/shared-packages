import { createContext } from 'react';

/**
 * The current crumb's ink, from the ui part that draws the trail. Internal: a
 * host's own `Breadcrumbs` has no part above it and keeps the primary.
 */
export const CurrentCrumbInk = createContext<string | undefined>(undefined);
