import { NavigationProvider as SharedProvider } from './navigation-context';
import { seenThrough } from '../../../platform/inline-level';

/** The shared `NavigationProvider`, with what only the native build reads of it. */
export const NavigationProvider = Object.assign(SharedProvider, { inlineLevel: seenThrough });
