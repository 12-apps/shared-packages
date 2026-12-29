import { afterEach, describe, expect, it, vi } from "vitest";
import { scrubUrl as nativeScrubUrl } from "../scrub-url.native";
import { scrubUrl as webScrubUrl } from "../scrub-url";
import { reactNativeUrl } from "./react-native-url";

/** The web's file asks the browser's `URL` (FUT-9371); the native one cuts the text itself (FUT-8887). */
const BUILDS = [
  ["web", webScrubUrl],
  ["native", nativeScrubUrl],
] as const;

type Build = (typeof BUILDS)[number][0];

/** One answer for both files, or one for each where the row says why. */
type Expected = string | Readonly<Record<Build, string>>;

const expectedOf = (expected: Expected, build: Build): string =>
  typeof expected === "string" ? expected : expected[build];

/**
 * One table, two runtimes (FUT-8887). `scrubUrl` runs in browsers and in React
 * Native apps, whose own `URL` class reads the origin and the path with a few
 * patterns: it left a query or a password in them.
 */
const ADDRESSES: ReadonlyArray<readonly [what: string, address: string, expected: Expected]> = [
  ["no path, a query", "https://shop.example?token=fake", "https://shop.example/"],
  ["no path, a query with a slash", "https://shop.example?next=/a/b&token=fake", "https://shop.example/"],
  ["no path, a fragment", "https://shop.example#token=fake", "https://shop.example/"],
  ["no path, a fragment with a slash", "https://shop.example#/a?token=fake", "https://shop.example/"],
  ["a path and a query", "https://shop.example/a?token=fake", "https://shop.example/a"],
  ["credentials", "https://ana:fake@shop.example/a", "https://shop.example/a"],
  ["credentials, a user alone", "https://ana@shop.example/a", "https://shop.example/a"],
  ["credentials, an @ in the password", "https://ana:fa@ke@shop.example/a", "https://shop.example/a"],
  ["credentials, two @ in the password", "https://ana:f@a@ke@shop.example/a", "https://shop.example/a"],
  ["credentials after backslashes", "\\\\ana:fake@shop.example/a", "/a"],
  ["credentials, a line break in the scheme", "ht\ntps://ana:fake@shop.example/a", "/a"],
  // The standard refuses a login in file://, and the web answers as the browser does; neither keeps it.
  ["credentials in file://", "file://ana:fake@shop.example/a", { web: "[unparseable-url]", native: "/a" }],
  ["credentials written in percents", "https://ana%3Afake%40shop.example/a", "[unparseable-url]"],
  ["a query written in percents, no path", "https://shop.example%3Ftoken=fake", "[unparseable-url]"],
  ["credentials and a query", "https://ana:fake@shop.example/a?token=fake", "https://shop.example/a"],
  ["credentials and a query, no path", "https://ana:fake@shop.example?token=fake", "https://shop.example/"],
  ["credentials in wss://", "wss://ana:fake@shop.example/live?token=fake", "/live"],
  ["credentials in //", "//ana:fake@shop.example/a?token=fake", "/a"],
  ["credentials in another scheme", "app://ana:fake@shop.example/a?token=fake", "/a"],
  ["a plain path", "https://shop.example/a", "https://shop.example/a"],
  ["a plain path, a slash at the end", "https://shop.example/a/", "https://shop.example/a/"],
  ["an address with no path", "https://shop.example", "https://shop.example/"],
  ["a host in capitals", "https://SHOP.Example/A", "https://shop.example/A"],
  ["a scheme in capitals", "HTTPS://shop.example/a", "/a"],
  ["a port", "https://shop.example:8443/a", "https://shop.example:8443/a"],
  ["the scheme's own port", "https://shop.example:443/a", "https://shop.example/a"],
  ["an IP and a port", "http://127.0.0.1:3000/a", "http://127.0.0.1:3000/a"],
  ["dots in the path", "https://shop.example/a/../b/./c", "https://shop.example/b/c"],
  ["a space and an accent in the path", "https://shop.example/a b/é", "https://shop.example/a%20b/%C3%A9"],
  ["blanks around it", "  https://shop.example/a?token=fake\n", "/a"],
  ["relative", "/acme/menu?q=pizza", "/acme/menu"],
  ["relative, no slash", "acme/menu#top", "/acme/menu"],
  ["empty", "", "/"],
  ["junk that reads as a path", "not a url", "/not%20a%20url"],
  ["junk that reads as a path of colons", "::::", "/::::"],
  ["junk with no host", "//", "[unparseable-url]"],
  ["junk in the port", "https://shop.example:fake/a", "[unparseable-url]"],
  ["a script", "javascript:alert(1)", "alert(1)"],
  ["a query after a full-width ?", "https://shop.example？token=fake", "[unparseable-url]"],
  ["a fragment after a full-width #", "https://shop.example＃token=fake", "[unparseable-url]"],
  ["credentials between full-width : and @", "https://ana：fake＠shop.example/a", "[unparseable-url]"],
  ["a query after a small ?", "https://shop.example﹖token=fake", "[unparseable-url]"],
  ["a query after a double ?", "https://shop.example⁇token=fake", "[unparseable-url]"],
  ["a query after a full-width ? in percents", "https://shop.example%EF%BC%9Ftoken=fake", "[unparseable-url]"],
  ["a query after a ? in percents twice", "https://shop.example%253Ftoken=fake/a", "[unparseable-url]"],
  ["a query after a ? in full-width percents", "https://shop.example％3Ftoken=fake/a", "[unparseable-url]"],
  ["percents that are no character", "https://shop.example%zz/a", "[unparseable-url]"],
  ["percents that are half a character", "https://shop.example%ff/a", "[unparseable-url]"],
  ["a bracket inside a host", "https://a[b/x", "[unparseable-url]"],
  ["brackets around what is no IP", "https://[::1？token=fake]/a", "[unparseable-url]"],
  ["a < with a letter before the long stroke", "https://a<b\u0338.example/a", "[unparseable-url]"],
  ["marks a host may hold", 'https://a"b`c{d}e.example/a?token=fake', 'https://a"b`c{d}e.example/a'],
];

/** An address inside another scheme is a path to every reader, and it kept its login. */
const NESTED: typeof ADDRESSES = [
  ["credentials in blob:", "blob:https://ana:fake@shop.example/a", "https://shop.example/a"],
  ["credentials in view-source:", "view-source:https://ana:fake@shop.example/a", "https://shop.example/a"],
  // Chromium reads this one by itself and answers "/": the same privacy, with less of the path.
  ["credentials in filesystem:", "filesystem:https://ana:fake@shop.example/a", "https://shop.example/a"],
  ["credentials, an @ in the password", "blob:https://ana:fa@ke@shop.example/a", "https://shop.example/a"],
  ["credentials, a scheme in capitals", "BLOB:HTTPS://ana:fake@shop.example/a", "/a"],
  ["credentials after one slash", "blob:https:/ana:fake@shop.example/a", "https://shop.example/a"],
  ["credentials after backslashes", "blob:https:\\\\ana:fake@shop.example/a", "https://shop.example/a"],
  ["credentials after a line break", "blob:ht\ntps://ana:fake@shop.example/a", "https://shop.example/a"],
  ["credentials and a query", "blob:https://ana:fake@shop.example/a?token=fake", "https://shop.example/a"],
  ["credentials and a fragment", "blob:https://ana:fake@shop.example/a#token=fake", "https://shop.example/a"],
  ["credentials, nested twice", "view-source:blob:https://ana:fake@shop.example/a", "https://shop.example/a"],
  ["credentials in another scheme's address", "view-source:app://ana:fake@shop.example/a", "/a"],
  ["an inner address that is refused", "blob:https://ana:fake@shop.example:fake/a", "[unparseable-url]"],
  ["no credentials", "blob:https://shop.example/0f8e-1c", "https://shop.example/0f8e-1c"],
  ["an address further down a path", "https://shop.example/go/https://other.example/a", "https://shop.example/go/https://other.example/a"],
  ["no address inside", "blob:null/0f8e-1c", "null/0f8e-1c"],
  ["an @ in what is not an address", "mailto:ana@shop.example?subject=fake", "ana@shop.example"],
];

/** Where the host ends and the path starts in a scheme the standard gives no rules of its own. */
const ANOTHER_SCHEME: typeof ADDRESSES = [
  ["credentials, no path", "app://ana:fake@shop.example", ""],
  ["credentials, no path, a query with a slash", "app://ana:fake@shop.example?next=/a", ""],
  ["credentials, no path, a fragment with a slash", "app://ana:fake@shop.example#/a", ""],
  ["credentials, an @ in the password", "app://ana:fa@ke@shop.example/a", "/a"],
  ["credentials in data://", "data://ana:fake@shop.example/a", "/a"],
  ["credentials, nested in blob:", "blob:app://ana:fake@shop.example/a?token=fake", "/a"],
  ["credentials, nested twice", "blob:view-source:app://ana:fake@shop.example/a", "/a"],
  ["an @ in the path", "app://shop.example/a/x@y", "/a/x@y"],
  ["two slashes in the path", "app://shop.example//x@y/a", "//x@y/a"],
  ["an empty host", "app:///a", "/a"],
  ["an empty host, two slashes in the path", "app:////x/a", "//x/a"],
  ["an empty host in file://", "file:////x/a", "//x/a"],
  ["no host", "app:/a", "/a"],
  ["an opaque path", "data:text/plain,a//b@c", "text/plain,a//b@c"],
];

/** What the standard and Chromium both refuse in a host (FUT-9371), written in percents. */
const REFUSED_IN_HOST = [..."#%/:<>?@[\\]^|\u0000\t\n\u001f\u007f"].map(
  (character) => `https://ab${encodeURIComponent(character)}cd.example/a`,
);

/**
 * Read as before FUT-9371, each class in its own way: React Native's maps nothing.
 * The `browser` column is Node's answer; Chromium differs on the two `<` rows and the two blanks.
 */
const READ_BY_EACH: ReadonlyArray<readonly [address: string, browser: string, native: string]> = [
  ["https://münchen.example/a?t=1", "https://xn--mnchen-3ya.example/a", "https://münchen.example/a"],
  ["https://ｅｘａｍｐｌｅ.com/a?t=1", "https://example.com/a", "https://ｅｘａｍｐｌｅ.com/a"],
  ["https://[::1]/a?t=1", "https://[::1]/a", "https://[::1]/a"],
  ["https://[::FFFF:1.2.3.4]/a?t=1", "https://[::ffff:102:304]/a", "https://[::ffff:1.2.3.4]/a"],
  // `<` or `>` and a long stroke are one letter, also with a character the standard ignores between them.
  ["https://a<\u0338b.example/a?t=1", "https://xn--ab-tjv.example/a", "https://a<\u0338b.example/a"],
  ["https://a<\u00ad\u0338b.example/a?t=1", "https://xn--ab-tjv.example/a", "https://a<\u00ad\u0338b.example/a"],
  ["https://a\uff1e\u200b\u0338b.example/a?t=1", "https://xn--ab-wjv.example/a", "https://a\uff1e\u200b\u0338b.example/a"],
  // Node refuses a blank in a host, where Chromium keeps it.
  ["https://ab%20cd.example/a?t=1", "[unparseable-url]", "https://ab%20cd.example/a"],
  ["https://ab\u00a0cd.example/a?t=1", "[unparseable-url]", "https://ab\u00a0cd.example/a"],
];

afterEach(() => vi.unstubAllGlobals());

describe.each(BUILDS)("the %s scrubUrl with the browser's URL", (build, scrubUrl) => {
  it.each(ADDRESSES)("%s: %j", (_what, address, expected) => {
    expect(scrubUrl(address)).toBe(expectedOf(expected, build));
  });

  it.each(NESTED)("nested, %s: %j", (_what, address, expected) => {
    expect(scrubUrl(address)).toBe(expectedOf(expected, build));
  });

  it.each(ANOTHER_SCHEME)("another scheme, %s: %j", (_what, address, expected) => {
    expect(scrubUrl(address)).toBe(expectedOf(expected, build));
  });

  it.each(REFUSED_IN_HOST)("%j is refused", (address) => {
    expect(scrubUrl(address)).toBe("[unparseable-url]");
  });

  it.each(READ_BY_EACH)("%j reads as before", (address, browser) => {
    expect(scrubUrl(address)).toBe(browser);
  });
});

/** The part of a stand-in both files read, from the host it gives and the address it was handed. */
abstract class StandInUrl {
  abstract readonly host: string;
  readonly pathname: string;
  constructor(address: string) {
    this.pathname = `/${address.trim().split(/[?#]/, 1)[0]?.split("/").slice(3).join("/") ?? ""}`;
  }
  get origin(): string {
    return `https://${this.host}`;
  }
}

describe.each(BUILDS)("the %s scrubUrl with a runtime that keeps a blank at the end of a host, as Chromium does", (_build, scrubUrl) => {
  /** Node refuses a blank in a host, so this stands in for Chromium: it trims the address and encodes the rest. */
  class BlankKeepingUrl extends StandInUrl {
    readonly host: string;
    constructor(address: string) {
      super(address);
      this.host = (address.trim().split("/")[2] ?? "").replaceAll(" ", "%20");
      if (this.host === "") throw new TypeError("Invalid URL");
    }
  }

  it.each([
    ["https://shop.example /a?token=fake", "https://shop.example%20/a"],
    ["// /a?token=fake", "/a"],
  ])("%j", (address, expected) => {
    vi.stubGlobal("URL", BlankKeepingUrl);
    expect(scrubUrl(address)).toBe(expected);
  });
});

describe.each(BUILDS)("the %s scrubUrl with a runtime that decodes percents in an IPv6 address, as Chromium does", (_build, scrubUrl) => {
  /** Node refuses those, so this stands in for Chromium. */
  class Ipv6DecodingUrl extends StandInUrl {
    readonly host: string;
    constructor(address: string) {
      super(address);
      this.host = decodeURIComponent(address.split("/")[2] ?? "").replace("[0::", "[::");
    }
  }

  it.each(["https://[%30::1]/a?token=fake", "https://[::%31]/a?token=fake"])("%j", (address) => {
    vi.stubGlobal("URL", Ipv6DecodingUrl);
    expect(scrubUrl(address)).toBe("https://[::1]/a");
  });
});

describe.each(BUILDS)("the %s scrubUrl with a runtime that reads no host in another scheme, as Chromium did before 130", (build, scrubUrl) => {
  const CurrentUrl = URL;

  /** The address is the same text; all of it after the scheme is called the path. */
  class HostInPathUrl extends CurrentUrl {
    override get pathname(): string {
      const special = this.origin !== "null" || this.protocol === "file:";
      return special ? super.pathname : (this.href.slice(this.protocol.length).split(/[?#]/, 1)[0] ?? "");
    }
  }

  it("is given a class that leaves the credentials in the path", () => {
    expect(new HostInPathUrl("app://ana:fake@shop.example/a?t=1").pathname).toBe("//ana:fake@shop.example/a");
  });

  it.each([...ADDRESSES, ...NESTED, ...ANOTHER_SCHEME])("%s: %j", (_what, address, expected) => {
    vi.stubGlobal("URL", HostInPathUrl);
    expect(scrubUrl(address)).toBe(expectedOf(expected, build));
  });
});

describe.each(BUILDS)("the %s scrubUrl with a runtime that keeps a separator in a host, as Chromium did in version 90", (_build, scrubUrl) => {
  /** The standard refuses those, so this stands in for the older one: it writes them in percents. */
  class SeparatorKeepingUrl extends StandInUrl {
    readonly host: string;
    constructor(address: string) {
      super(address);
      const host = decodeURIComponent(address.split("/")[2] ?? "").normalize("NFKC");
      this.host = encodeURIComponent(host.toLowerCase());
    }
  }

  it.each([
    "https://shop.example＃token=fake/a",
    "https://shop.example%23token=fake/a",
    "https://ana%40fake/a",
    "https://ana＠fake/a",
    "https://shop.example<fake/a",
    "https://shop.example>fake/a",
    "https://shop.example|fake/a",
  ])("%j is refused", (address) => {
    vi.stubGlobal("URL", SeparatorKeepingUrl);
    expect(scrubUrl(address)).toBe("[unparseable-url]");
  });
});

describe("the native scrubUrl with React Native's URL", () => {
  const NativeUrl = reactNativeUrl();

  it("is given the real class, which keeps the query in the origin", () => {
    expect(new NativeUrl("https://shop.example?token=fake").origin).toContain("token=fake");
  });

  it.each(ADDRESSES)("%s: %j", (_what, address, expected) => {
    vi.stubGlobal("URL", NativeUrl);
    expect(nativeScrubUrl(address)).toBe(expectedOf(expected, "native"));
  });

  it.each(NESTED)("nested, %s: %j", (_what, address, expected) => {
    vi.stubGlobal("URL", NativeUrl);
    expect(nativeScrubUrl(address)).toBe(expectedOf(expected, "native"));
  });

  it.each(ANOTHER_SCHEME)("another scheme, %s: %j", (_what, address, expected) => {
    vi.stubGlobal("URL", NativeUrl);
    expect(nativeScrubUrl(address)).toBe(expectedOf(expected, "native"));
  });

  it.each(REFUSED_IN_HOST)("%j is refused", (address) => {
    vi.stubGlobal("URL", NativeUrl);
    expect(nativeScrubUrl(address)).toBe("[unparseable-url]");
  });

  it.each(READ_BY_EACH)("%j reads as before", (address, _browser, native) => {
    vi.stubGlobal("URL", NativeUrl);
    expect(nativeScrubUrl(address)).toBe(native);
  });

  it("reads the longest host it accepts, and refuses a longer one", () => {
    vi.stubGlobal("URL", NativeUrl);
    const longest = "é".repeat(4_096);
    expect(nativeScrubUrl(`https://${longest}/a?token=fake`)).toBe(`https://${longest}/a`);
    expect(nativeScrubUrl(`https://${longest}é/a?token=fake`)).toBe("[unparseable-url]");
  });

  it("refuses a very long host without normalizing it, whose time grows with the square of the length", () => {
    vi.stubGlobal("URL", NativeUrl);
    const normalize = vi.spyOn(String.prototype, "normalize");
    const answer = nativeScrubUrl(`https://a${"\u0301\u0323".repeat(50_000)}.example/a`);
    const calls = normalize.mock.calls.length;
    normalize.mockRestore();
    expect({ answer, calls }).toEqual({ answer: "[unparseable-url]", calls: 0 });
  });

  it.each(["https://[::1]:3000/a?token=fake", "https://ana:fake@café.example/a?token=fake"])(
    "%j keeps nothing private, though the class cannot rewrite its host",
    (address) => {
      vi.stubGlobal("URL", NativeUrl);
      expect(nativeScrubUrl(address)).toMatch(/^https:\/\/(\[::1\]:3000|café\.example)\/a$/);
    },
  );
});
