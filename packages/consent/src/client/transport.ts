/**
 * The host's own request, and where it mounted the consent routes.
 *
 * `request` resolves with the answer's `data`, and rejects on a refusal with an
 * error that carries the HTTP `status` (the unsubscribe page tells a dead link,
 * 400, from a failure). It sends the session the way the host's other calls do.
 */
export interface ConsentTransport {
  request: <T>(path: string, init?: { method: "PUT" | "POST"; body: unknown }) => Promise<T>;
  /** The mount path of the package's routes, with no trailing slash. */
  basePath: string;
}
