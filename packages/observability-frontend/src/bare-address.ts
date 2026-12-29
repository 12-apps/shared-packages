/**
 * The bare address of a URL: where it points, with no query, no fragment and no
 * credentials. The reading behind React Native's `scrubUrl`
 * (`./scrub-url.native`); the web's build asks the browser and never ships this.
 *
 * It does not ask the runtime's `URL` for the `origin` and the `pathname`
 * (FUT-8887). React Native's own class reads them with a few patterns: the
 * origin of `https://host?token=…` kept the query, and an address with a user
 * and password came back whole as the path. So the text is cut here, by the
 * browser's rules (the WHATWG URL standard).
 *
 * It throws on an address the browser refuses, as `new URL` does.
 */

/** The schemes the standard calls special, and the port each one leaves out. */
const DEFAULT_PORTS: Readonly<Record<string, string>> = {
  "http:": "80",
  "https:": "443",
  "ws:": "80",
  "wss:": "443",
  "ftp:": "21",
  "file:": "",
};

/** What a relative address is read against, so it always has somewhere to stand. */
const BASE_SCHEME = "http:";
const BASE_ORIGIN = "http://localhost";

interface BareAddress {
  /** `null` in words for a scheme that is not the web's, as the browser says it. */
  origin: string;
  path: string;
}

export function bareAddress(address: string): BareAddress {
  // First of all, so nothing after this line ever holds the query or the fragment.
  const [text = ""] = trimmed(address).split(/[?#]/, 1);
  const scheme = /^[a-z][a-z\d+.-]*:/i.exec(text)?.[0].toLowerCase() ?? "";
  const rest = text.slice(scheme.length);

  if (scheme !== "" && !(scheme in DEFAULT_PORTS)) return { origin: "null", path: otherSchemePath(rest) };
  return webAddress(scheme, rest.replace(/\\/g, "/"));
}

/** What follows a scheme the standard calls special, or no scheme at all. */
function webAddress(scheme: string, rest: string): BareAddress {
  const absolute = rest.startsWith("//");
  if (scheme === "file:") {
    return { origin: "null", path: cleanPath(absolute ? split(rest.slice(2)).path : rest) };
  }
  const over = scheme || BASE_SCHEME;
  if (over === BASE_SCHEME && !absolute) return { origin: BASE_ORIGIN, path: cleanPath(rest) };
  const { authority, path } = split(rest.replace(/^\/+/, ""));
  return { origin: `${over}//${hostAndPort(authority, over)}`, path: cleanPath(path) };
}

/** The standard drops the blanks around an address, and the tabs and line breaks inside it. */
function trimmed(address: string): string {
  let start = 0;
  let end = address.length;
  while (start < end && address.charCodeAt(start) <= 0x20) start += 1;
  while (end > start && address.charCodeAt(end - 1) <= 0x20) end -= 1;
  return address.slice(start, end).replace(/[\t\n\r]/g, "");
}

/** `user:pass@host:port/path` in two, at the first slash. */
function split(text: string): { authority: string; path: string } {
  const slash = text.indexOf("/");
  return slash === -1 ? { authority: text, path: "" } : { authority: text.slice(0, slash), path: text.slice(slash) };
}

/** `intent://host/path`, `mailto:…`: the path alone, and none at all where there is none. */
function otherSchemePath(rest: string): string {
  if (!rest.startsWith("/")) return encoded(rest, /[^ -~]/gu);
  if (!rest.startsWith("//")) return cleanPath(rest);
  const { authority, path } = split(rest.slice(2));
  portOf(withoutCredentials(authority));
  return path === "" ? "" : cleanPath(path);
}

/** Everything up to the LAST `@`: a password may hold one of its own. */
function withoutCredentials(authority: string): string {
  return authority.slice(authority.lastIndexOf("@") + 1);
}

/** The digits after the host, or none; anything else there is an address the browser refuses. */
function portOf(place: string): { host: string; port: string } {
  const [, host = "", port = ""] = /^(\[[^\]]*\]|[^:]*)(?::(\d*))?$/.exec(place) ?? refuse();
  if (Number(port) > 65_535) refuse();
  return { host, port: port === "" ? "" : String(Number(port)) };
}

function hostAndPort(authority: string, scheme: string): string {
  const { host, port } = portOf(withoutCredentials(authority));
  const name = cleanHost(host);
  return port === "" || port === DEFAULT_PORTS[scheme] ? name : `${name}:${port}`;
}

/** Names the standard writes as they are, once lower-cased. */
const PLAIN_HOST = /^(?!.*xn--)(?:[a-z\d_-]+\.)*[a-z_-][a-z\d_-]*\.?$/;

/** An IPv6 address, the one host that holds colons and brackets. */
const IPV6_HOST = /^\[[\da-f:.]+\]$/;

/** What the standard and Chromium both refuse in a host; the second half is the control characters. */
const REFUSED_IN_HOST = /[#%/:<>?@[\\\]^|]|[^ -~\u0080-\uffff]/;

/** Far above any real host: a DNS name has 253 characters, and one written in percents at most 12 for each. */
const LONGEST_HOST = 4_096;

/** `<` or `>` and a long stroke are one letter (`≮`), also with characters the standard ignores between them. */
const STRUCK_LETTER = /[<>][\u0080-\uffff]*\u0338/g;

/**
 * Whether a separator hides in the host: in percents, full width (`？`), or both.
 * React Native's class keeps those, with the private text behind. Bad percents
 * throw, which refuses the host too. A blank is left alone: Chromium keeps it.
 */
function holdsSeparator(host: string): boolean {
  const plain = decodeURIComponent(host).normalize("NFKC");
  return REFUSED_IN_HOST.test(plain.replace(STRUCK_LETTER, ""));
}

/**
 * An accented name, an IP in an unusual spelling: rewriting those takes the
 * standard's own tables, so the runtime is asked, with the HOST alone. Its
 * ANSWER is checked, not what it is handed: a browser has already decoded and
 * mapped it, or refused it, while React Native's class answers it as typed.
 */
function cleanHost(host: string): string {
  const lower = host.toLowerCase();
  if (PLAIN_HOST.test(lower)) return lower;
  if (lower === "" || lower.length > LONGEST_HOST) refuse();
  // The slash keeps a blank at the end of the host, which is part of it.
  const read = new URL(`https://${lower}/`).host;
  // React Native's class cuts an IPv6 address at its first colon.
  const name = read === "" || (lower.startsWith("[") && !read.endsWith("]")) ? lower : read;
  if (!IPV6_HOST.test(name) && holdsSeparator(name)) refuse();
  return name;
}

/** What Chromium percent-encodes in a path (measured on 158): the standard's set, and `|`. */
const REFUSED_IN_PATH = /[^!$%&'()*+,\-./\d:;=@A-Z[\\\]_a-z~]/gu;

/** `.` and `..` walked, and what may not stand in a path percent-encoded. */
function cleanPath(path: string): string {
  const segments = path.replace(/^\//, "").split("/");
  const kept: string[] = [];
  segments.forEach((segment, at) => {
    const dots = segment.replace(/%2e/gi, ".");
    if (dots === "..") kept.pop();
    if (dots !== "." && dots !== "..") kept.push(encoded(segment, REFUSED_IN_PATH));
    else if (at === segments.length - 1) kept.push("");
  });
  return `/${kept.join("/")}`;
}

function encoded(text: string, refused: RegExp): string {
  return text.replace(refused, (character) => {
    try {
      return encodeURIComponent(character);
    } catch {
      return "%EF%BF%BD"; // Half of a surrogate pair: the standard's replacement character.
    }
  });
}

function refuse(): never {
  throw new TypeError("Not an address");
}
