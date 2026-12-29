/**
 * Service workers on a device: there are none.
 *
 * Both functions answer as `register.ts` does in a browser that supports no
 * worker: they return, and nothing downstream branches on it. What a worker
 * gives a web app (an install prompt, an offline shell) an installed app has
 * already; push arrives through the platform's own service, not through here.
 */
export interface RegisterServiceWorkerOptions {
  /** The worker script's URL. Read only in a browser. */
  path?: string;
  /** The scope to claim. Read only in a browser. */
  scope?: string;
}

/** Registers nothing: a device hosts no worker. */
export const registerServiceWorker: (options?: RegisterServiceWorkerOptions) => void = () => undefined;

/** Reaches nobody: there is no active worker to post to. */
export const postToServiceWorker: (message: unknown) => void = () => undefined;
