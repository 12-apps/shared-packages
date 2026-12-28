/**
 * What a completed pull does when the host names nothing: the browser's reload,
 * after asking the service worker for a new deploy.
 */
import { reloadApp } from "./reload";

/** What a pull runs; `undefined` where the platform has no reload of its own. */
export type DefaultRefresh = (() => void | Promise<unknown>) | undefined;

export const defaultRefresh: DefaultRefresh = () => reloadApp();
