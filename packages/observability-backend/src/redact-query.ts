import { createRedactor } from '@12-apps/integration-log';

/**
 * The query string of an outgoing call, without its secrets (FUT-7893).
 *
 * The SDK records every outgoing `fetch` and `node:http` call as a breadcrumb
 * and, with tracing on, as a span, and keeps the raw query on both. Several
 * providers take a credential there (`?auth_token=…`), under a field NAMED
 * `http.query`, which redaction by field name leaves alone.
 *
 * Which parameters are secret is `@12-apps/integration-log`'s decision: there
 * is no second list here.
 */
const redactor = createRedactor();

const REDACTED = '[redacted]';

/** Fields that hold a URL, or a path with its query. The last three are headers of the request served. */
const URL_FIELDS = new Set([
  'url',
  'url.full',
  'http.url',
  'http.target',
  'referer',
  'x-forwarded-uri',
  'http.request.header.referer',
]);

/** Fields that hold only the query, with or without its leading `?`. */
const QUERY_FIELDS = new Set(['http.query', 'url.query', 'query_string']);

/** A parameter whose whole value is a marker this redaction already wrote. */
const REDACTED_PARAMETER = /^[^=]*=\[redacted:[a-z]{1,10}:(?:len=\d{1,7}(?::last4=\d{4})?|array|object)\]$/;

function decodes(query: string): boolean {
  try {
    decodeURIComponent(query);
    return true;
  } catch {
    return false;
  }
}

/**
 * A query that does not decode goes whole: its parameter names cannot be read,
 * so nothing says which value is the secret.
 */
function redactUrl(url: string): string {
  const at = url.indexOf('?');
  if (at === -1) return redactor.url(url);
  const query = url.slice(at + 1);
  if (!decodes(query)) return `${redactor.url(url.slice(0, at))}?${REDACTED}`;
  if (!query.includes('=[redacted:')) return redactor.url(url);
  return `${redactor.url(url.slice(0, at))}?${query.split('&').map(redactParameter).join('&')}`;
}

/**
 * A breadcrumb is redacted when it is recorded and again with its event. The
 * second pass keeps a marker as it is: redacting it again would report the
 * marker's own length in place of the secret's.
 */
function redactParameter(parameter: string): string {
  return REDACTED_PARAMETER.test(parameter) ? parameter : redactor.url(`?${parameter}`).slice(1);
}

/** The redactor reads parameters only after a `?`, which a span's query lacks. */
function redactQuery(query: string): string {
  return query.startsWith('?') ? redactUrl(query) : redactUrl(`?${query}`).slice(1);
}

/** How to redact this field's text, or undefined when it holds no query. */
export function queryRedactorFor(field: string): ((text: string) => string) | undefined {
  const name = field.toLowerCase();
  if (URL_FIELDS.has(name)) return redactUrl;
  return QUERY_FIELDS.has(name) ? redactQuery : undefined;
}
