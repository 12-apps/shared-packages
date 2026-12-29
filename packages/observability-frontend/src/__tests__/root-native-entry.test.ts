/**
 * The root entry under the `react-native` condition (FUT-7231): the web root's
 * names and types, reporting to the reporter the host bound, silent until one
 * is, and reaching no browser SDK and no browser global.
 *
 * What it hands over is scrubbed first, so there is a case per personal field
 * the web scrub covers, in the detail and on the error itself.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

vi.mock("@sentry/react", () => ({}));

import * as native from "../index.native";
import * as web from "../index";
import { bindErrorReporter } from "../report.native";

function bind(): ReturnType<typeof vi.fn> {
  const reporter = vi.fn();
  bindErrorReporter(reporter);
  return reporter;
}

/** An HTTP client's error: it keeps the answer it got, and that is where a payer's data sits. */
class ResponseError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`status ${String(status)}`);
    this.name = "ResponseError";
  }
}

afterEach(() => {
  bindErrorReporter(null);
  native.resetObservabilityForTests();
  native.resetErrorClassifiersForTests();
  native.resetSpanTextScrubberForTests();
  vi.unstubAllGlobals();
});

/** A module's names and their types; whether one is a `const` or a `function` is not part of its API. */
type Signatures<Module> = { -readonly [Name in keyof Module]: Module[Name] };

describe("the same API as the web root", () => {
  it("exports the same runtime names", () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort());
  });

  it("gives each name the same type", () => {
    expectTypeOf<Signatures<typeof native>>().toEqualTypeOf<Signatures<typeof web>>();
    expectTypeOf<native.ObservabilityContext>().toEqualTypeOf<web.ObservabilityContext>();
    expectTypeOf<native.ObservabilityApp>().toEqualTypeOf<web.ObservabilityApp>();
    expectTypeOf<native.ErrorClassifiers>().toEqualTypeOf<web.ErrorClassifiers>();
    expectTypeOf<native.SpanTextScrubber>().toEqualTypeOf<web.SpanTextScrubber>();
  });
});

describe("before a reporter is bound", () => {
  it("does nothing and throws nothing, whatever is called", () => {
    const calls = [
      () => native.reportError(new Error("offline"), { operation: "GET reports" }),
      () => native.reportWarning("contact not saved"),
      () => native.reportRouteCrash(new Error("render"), "\n in Page"),
      () => native.setObservabilityContext({ tenant: "acme" }),
      () => native.setErrorClassifiers({}),
      () => native.setSpanTextScrubber((text) => text),
      () => native.adoptSdkForTests({}),
      () => native.setQuietWindowForTests(null),
    ];
    for (const call of calls) expect(call).not.toThrow();
  });

  it("drops the report instead of replaying it, as the web does before startObservability", () => {
    native.reportError(new Error("early"));
    native.reportWarning("early");
    native.reportRouteCrash(new Error("early"));

    const reporter = bind();
    expect(reporter).not.toHaveBeenCalled();

    const late = new Error("late");
    native.reportError(late);
    expect(reporter).toHaveBeenCalledExactlyOnceWith(late, { level: "error" });
  });

  it("goes quiet again once the host unbinds", () => {
    const reporter = bind();
    bindErrorReporter(null);
    native.reportError(new Error("late"));
    expect(reporter).not.toHaveBeenCalled();
  });
});

describe("startObservability", () => {
  it("settles with no request, whether or not the host names an endpoint", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);

    await expect(native.startObservability("waiter")).resolves.toBeUndefined();
    await expect(native.startObservability("waiter", { endpoint: "/config" })).resolves.toBeUndefined();

    expect(fetched).not.toHaveBeenCalled();
  });
});

describe("what reaches the reporter", () => {
  it("a caught error, at error level with its detail", () => {
    const reporter = bind();
    const failure = new TypeError("Network request failed");
    native.reportError(failure, { operation: "PUT orders", status: 502 });

    expect(reporter).toHaveBeenCalledExactlyOnceWith(failure, { operation: "PUT orders", status: 502, level: "error" });
    // The same object, so a reporter that already sent it recognises it.
    expect(reporter.mock.calls[0]?.[0]).toBe(failure);
  });

  it("a warning, as its message at warning level", () => {
    const reporter = bind();
    native.reportWarning("contact not saved", { orderId: "o1" });
    expect(reporter).toHaveBeenCalledExactlyOnceWith("contact not saved", { orderId: "o1", level: "warning" });
  });

  it("a route crash, tagged as the boundary's, with its component stack when there is one", () => {
    const reporter = bind();
    const crash = new Error("render");
    native.reportRouteCrash(crash, "\n in Page");
    native.reportRouteCrash(crash, null);

    const tags = { "error.source": "route-boundary" };
    expect(reporter).toHaveBeenNthCalledWith(1, crash, { componentStack: "\n in Page", tags, level: "error" });
    expect(reporter).toHaveBeenNthCalledWith(2, crash, { tags, level: "error" });
  });

  it("its own level and tags, over a caller's detail that uses those names", () => {
    const reporter = bind();
    native.setObservabilityContext({ tenant: "acme" });
    native.reportWarning("w", { level: "fatal", tags: { tenant: "other" } });
    expect(reporter).toHaveBeenCalledExactlyOnceWith("w", { level: "warning", tags: { tenant: "acme" } });
  });
});

describe("the context", () => {
  it("set before binding still tags what is reported after it, in the web's words", () => {
    native.setObservabilityContext({ tenant: "acme", role: null, impersonating: false });
    const reporter = bind();
    native.setObservabilityContext({ tenant: undefined, impersonatedStore: null });
    native.reportWarning("w");

    expect(reporter).toHaveBeenCalledExactlyOnceWith("w", {
      level: "warning",
      tags: { tenant: "acme", role: "anonymous", impersonating: "false", impersonated_store: "none" },
    });
  });

  it("is forgotten by resetObservabilityForTests, which leaves the reporter bound", () => {
    const reporter = bind();
    native.setObservabilityContext({ tenant: "acme" });
    native.resetObservabilityForTests();
    native.reportWarning("w");
    expect(reporter).toHaveBeenCalledExactlyOnceWith("w", { level: "warning" });
  });

  it("follows the hook as the shell learns who is signed in", () => {
    const reporter = bind();
    const { rerender } = renderHook((props: native.ObservabilityContext) => native.useObservabilityContext(props), {
      initialProps: {},
    });
    native.reportWarning("signed out");
    rerender({ tenant: "acme", role: "WAITER" });
    native.reportWarning("signed in");

    expect(reporter).toHaveBeenNthCalledWith(1, "signed out", { level: "warning" });
    expect(reporter).toHaveBeenNthCalledWith(2, "signed in", {
      level: "warning",
      tags: { tenant: "acme", role: "WAITER" },
    });
  });
});

describe("the noise rules run before the reporter", () => {
  it("asks the host's classifiers, with the very error that was thrown", () => {
    const reporter = bind();
    const routine = new ResponseError(400, { email: "ana@example.com" });
    const isIgnorableResponse = vi.fn((error: unknown) => error === routine);
    native.setErrorClassifiers({ isIgnorableResponse });

    native.reportError(routine);
    expect(isIgnorableResponse).toHaveBeenCalledWith(routine);
    expect(reporter).not.toHaveBeenCalled();

    native.reportError(new ResponseError(502, null));
    expect(reporter).toHaveBeenCalledOnce();
  });

  it("drops a stale chunk, except from the route boundary", () => {
    const reporter = bind();
    class ChunkGone extends Error {}
    native.setErrorClassifiers({ isStaleChunk: (error) => error instanceof ChunkGone });

    native.reportError(new ChunkGone("gone"));
    native.reportError(new Error("Failed to fetch dynamically imported module"));
    expect(reporter).not.toHaveBeenCalled();

    native.reportRouteCrash(new ChunkGone("gone"));
    expect(reporter).toHaveBeenCalledOnce();
  });
});

/** One field per kind of personal data `scrub` covers, in the spellings callers use. */
const PERSONAL: [kind: string, field: string, value: string][] = [
  ["tax id", "tax_id", "39053344705"],
  ["CPF", "cpf", "39053344705"],
  ["CNPJ", "cnpj", "11222333000181"],
  ["document", "document", "39053344705"],
  ["e-mail", "email", "ana@example.com"],
  ["phone", "phone", "+5511999990000"],
  ["phone number", "phoneNumber", "+5511999990000"],
  ["buyer e-mail", "buyerEmail", "ana@example.com"],
  ["buyer phone", "buyerPhone", "+5511999990000"],
  ["buyer name", "buyerName", "Ana Souza"],
  ["customer", "customer", "Ana Souza"],
  ["customer name", "customerName", "Ana Souza"],
  ["name", "name", "Ana Souza"],
  ["card", "card", "4111111111111111"],
  ["card number", "cardNumber", "4111111111111111"],
  ["card check code", "cvv", "123"],
  ["card check code, other spelling", "cvc", "123"],
  ["card holder", "holder", "Ana Souza"],
  ["card holder name", "holderName", "Ana Souza"],
  ["token", "token", "tok-123"],
  ["authorization header", "Authorization", "Bearer tok-123"],
  ["password", "password", "hunter2"],
  ["secret", "secret", "hunter2"],
  ["address", "address", "Rua A, 10"],
  ["postal code", "postal-code", "01310100"],
  ["zip code", "zipCode", "01310100"],
];

/** Every string a reporter could reach from what it was handed, symbol keys and hidden properties included. */
function reachable(value: unknown, seen = new Set<unknown>()): string[] {
  if (typeof value === "string") return [value];
  if (typeof value !== "object" || value === null || seen.has(value)) return [];
  seen.add(value);
  return Reflect.ownKeys(value).flatMap((key) => reachable((value as Record<PropertyKey, unknown>)[key], seen));
}

describe("personal data never reaches the reporter", () => {
  it.each(PERSONAL)("%s, in the detail at any depth, of an error and of a warning", (_kind, field, value) => {
    const reporter = bind();
    const detail = { orderId: "o1", [field]: value, payer: { list: [{ [field]: value }] } };
    native.reportError(new Error("failed"), detail);
    native.reportWarning("failed", detail);

    for (const [, sent] of reporter.mock.calls) {
      expect(JSON.stringify(sent)).not.toContain(value);
      expect(sent).toMatchObject({ orderId: "o1", [field]: "[redacted]" });
    }
    expect(reporter).toHaveBeenCalledTimes(2);
  });

  it.each(PERSONAL)("%s, on the answer an error carries, on its cause and in a thrown object", (_kind, field, value) => {
    const reporter = bind();
    const body = { code: "REFUSED", [field]: value };
    native.reportError(new ResponseError(502, body));
    native.reportRouteCrash(new Error("wrapped", { cause: new ResponseError(502, body) }));
    native.reportError(new AggregateError([new ResponseError(502, body)], "all failed"));
    native.reportError(body);

    expect(reporter).toHaveBeenCalledTimes(4);
    for (const [sent] of reporter.mock.calls) expect(reachable(sent)).not.toContain(value);
    expect(reporter.mock.calls[3]?.[0]).toEqual({ code: "REFUSED", [field]: "[redacted]" });
  });

  it("a query string in the url a request is reported with", () => {
    const reporter = bind();
    native.reportError(new Error("failed"), { url: "https://api.example.com/orders/o1?token=tok-123#x" });
    expect(reporter.mock.calls[0]?.[1]).toEqual({ url: "https://api.example.com/orders/o1", level: "error" });
  });
});

describe("no more than the web's event carries", () => {
  it("an error's class and text, and none of its own properties, listed as personal or not", () => {
    const reporter = bind();
    const original = Object.assign(new ResponseError(502, { telefone: "11999990000" }), {
      url: "https://api.example.com/orders?token=tok-123",
      [Symbol("request")]: { accessToken: "tok-456" },
    });
    native.reportError(new Error("wrapped", { cause: original }));
    native.reportError(original);

    const [wrapped, sent] = reporter.mock.calls.map(([error]) => error as Error);
    for (const error of [wrapped?.cause, sent]) {
      expect(error).toBeInstanceOf(ResponseError);
      expect(Reflect.ownKeys(error as object).sort()).toEqual(["message", "name", "stack"]);
      expect(error).toMatchObject({ name: "ResponseError", message: "status 502", stack: original.stack });
    }
    expect(original).toMatchObject({ status: 502, body: { telefone: "11999990000" } });
  });

  it("the errors an error links, and not a cause or an item that is something else", () => {
    const reporter = bind();
    const refused = new Error("refused");
    native.reportError(new AggregateError([refused, { senha: "hunter2" }], "all failed", { cause: { senha: "hunter2" } }));

    const sent = reporter.mock.calls[0]?.[0] as AggregateError;
    expect(sent).toBeInstanceOf(AggregateError);
    expect(sent.errors).toEqual([refused]);
    expect(sent.cause).toBeUndefined();
  });

  it("five linked errors at most, as the web SDK links, however long the chain", () => {
    const reporter = bind();
    const chain = Array.from({ length: 20_000 }, (_, index) => `cause ${String(index + 1)}`).reduce(
      (cause, message) => new Error(message, { cause }),
      new Error("cause 0"),
    );
    native.reportError(chain);

    const messages: string[] = [];
    for (let error = reporter.mock.calls[0]?.[0] as Error | undefined; error; error = error.cause as Error | undefined) {
      messages.push(error.message);
    }
    expect(messages).toEqual([20_000, 19_999, 19_998, 19_997, 19_996, 19_995].map((index) => `cause ${String(index)}`));
  });

  it("a link back to an error already met, past the limit too", () => {
    const reporter = bind();
    const items = Array.from({ length: 7 }, (_, index) => new Error(`item ${String(index)}`));
    const several = new AggregateError(items, "all failed");
    several.errors.push(items[0], several);
    native.reportError(several);

    const sent = reporter.mock.calls[0]?.[0] as AggregateError;
    expect(sent.errors).toHaveLength(7);
    expect(sent.errors.slice(0, 6)).toEqual([...items.slice(0, 5), items[0]]);
    expect(sent.errors[6]).toBe(sent);
  });

  it("a count of frames to take off: kept, on an error with only its text, on a copy and on a linked error", () => {
    const reporter = bind();
    const textAlone = Object.assign(new Error("boom"), { framesToPop: 1 });
    const linked = Object.assign(new ResponseError(400, null), { framesToPop: 3 });
    native.reportError(textAlone);
    native.reportError(Object.assign(new ResponseError(502, null), { framesToPop: 2, cause: linked }));
    expect(reporter.mock.calls[0]?.[0]).toBe(textAlone);
    expect(reporter.mock.calls[1]?.[0]).toMatchObject({ framesToPop: 2, cause: { framesToPop: 3 } });
  });

  it.each([
    ["text", "ana@example.com"],
    ["an object", { email: "ana@example.com" }],
    ["not finite", Number.POSITIVE_INFINITY],
    ["not a number", Number.NaN],
  ])("a count of frames that is %s: dropped", (_kind, framesToPop) => {
    const reporter = bind();
    native.reportError(Object.assign(new Error("boom"), { framesToPop }));
    expect(Reflect.ownKeys(reporter.mock.calls[0]?.[0] as Error).sort()).toEqual(["message", "name", "stack"]);
  });

  it("a marker for what lies past the depth the scrub redacts to", () => {
    const reporter = bind();
    const nest = (levels: number): unknown => (levels === 0 ? { email: "ana@example.com" } : { in: nest(levels - 1) });
    native.reportError(nest(20), { operation: "PUT orders", deep: nest(20), list: [nest(5)] });

    const [error, detail] = reporter.mock.calls[0] as [unknown, Record<string, unknown>];
    expect(reachable([error, detail])).not.toContain("ana@example.com");
    expect(detail.operation).toBe("PUT orders");
    expect(reachable(detail.deep)).toEqual(["[truncated]"]);
    expect(reachable(detail.list)).toEqual(["[truncated]"]);
  });

  it("keeps the last level the scrub does redact", () => {
    const reporter = bind();
    native.reportWarning("w", { a: { b: { c: { d: { e: { f: { code: "X1", email: "ana@example.com" } } } } } } });
    expect(reachable(reporter.mock.calls[0]?.[1])).toEqual(["X1", "[redacted]", "warning"]);
  });

  it("the path alone of a url in a breadcrumb the detail holds", () => {
    const reporter = bind();
    const url = "https://api.example.com/orders/o1?token=tok-123";
    native.reportError({ url }, { breadcrumbs: [{ category: "fetch", data: { url, method: "GET" } }] });

    const cut = "https://api.example.com/orders/o1";
    expect(reporter).toHaveBeenCalledExactlyOnceWith(
      { url: cut },
      { breadcrumbs: [{ category: "fetch", data: { url: cut, method: "GET" } }], level: "error" },
    );
  });

  it("ends on an error that is its own cause", () => {
    const reporter = bind();
    const loop = new Error("loop");
    loop.cause = loop;
    native.reportError(loop);
    const sent = reporter.mock.calls[0]?.[0] as Error;
    expect(sent.cause).toBe(sent);
  });
});

/** `target` with a property that throws when it is read. */
function trap<Target extends object>(target: Target, key: string): Target {
  return Object.defineProperty(target, key, {
    enumerable: true,
    get: () => {
      throw new Error(`${key} was read`);
    },
  });
}

function revoked(target: object): object {
  const { proxy, revoke } = Proxy.revocable(target, {});
  revoke();
  return proxy;
}

/** The mark the Sentry SDK leaves, hidden, on a value it sent; it then ignores that value. */
const SENTRY_MARK = "__sentry_captured__";

/** A reporter that marks what it sends, as an SDK does. A mark that is refused is ignored, as by the SDK. */
function bindMarking(mark: PropertyKey): ReturnType<typeof vi.fn> {
  const reporter = vi.fn((error: unknown) => {
    Reflect.defineProperty(error as object, mark, { value: true, writable: true, configurable: true });
  });
  bindErrorReporter(reporter);
  return reporter;
}

describe("an error reported again", () => {
  it.each<[string, PropertyKey, () => Error]>([
    ["that has only its text, marked by Sentry", SENTRY_MARK, () => new Error("boom")],
    ["that has only its text, marked by another SDK", Symbol("sent"), () => new Error("boom")],
    ["of an HTTP client, marked by Sentry", SENTRY_MARK, () => new ResponseError(502, { email: "ana@example.com" })],
    ["of an HTTP client, marked by another SDK", Symbol("sent"), () => new ResponseError(502, { email: "ana@example.com" })],
    ["that is its own cause", SENTRY_MARK, () => {
      const loop = new Error("loop");
      loop.cause = loop;
      return loop;
    }],
  ])("%s: the same object, with its mark, after another error and as a crash", (_kind, mark, make) => {
    const reporter = bindMarking(mark);
    const error = make();
    native.reportError(error);
    native.reportError(new Error("another"));
    native.reportError(error);
    native.reportRouteCrash(error);

    const [first, another, second, crash] = reporter.mock.calls.map(([sent]) => sent as Error);
    expect(another).not.toBe(first);
    expect(second).toBe(first);
    expect(crash).toBe(first);
    expect(Reflect.get(second as object, mark)).toBe(true);
    expect(reachable(second)).not.toContain("ana@example.com");
  });

  it("that changed in between: the same object, with what the original holds now", () => {
    const reporter = bindMarking(SENTRY_MARK);
    const error = Object.assign(new ResponseError(502, null), { cause: new Error("first cause") });
    native.reportError(error);
    const sent = reporter.mock.calls[0]?.[0] as Error;
    expect(sent.cause).toMatchObject({ message: "first cause" });

    Object.assign(error, { message: "changed", cause: new ResponseError(400, { email: "ana@example.com" }) });
    native.reportError(error);
    expect(reporter.mock.calls[1]?.[0]).toBe(sent);
    expect(sent).toMatchObject({ message: "changed", cause: { message: "status 400" } });
    expect(reachable(sent)).not.toContain("ana@example.com");

    Object.assign(error, { cause: undefined });
    native.reportError(error);
    expect(Reflect.ownKeys(sent)).not.toContain("cause");
  });

  it.each<[string, PropertyKey, boolean]>([
    ["listed", "body", true],
    ["hidden", "body", false],
    ["under a symbol", Symbol("request"), false],
    ["under the mark's own name", SENTRY_MARK, false],
  ])("with data its caller added after the mark, %s: a copy without the data, still marked", (_kind, key, enumerable) => {
    const reporter = bindMarking(SENTRY_MARK);
    const error = new Error("boom");
    native.reportError(error);
    Reflect.defineProperty(error, key, { value: { email: "ana@example.com" }, enumerable, configurable: true });
    native.reportError(error);

    const sent = reporter.mock.calls[1]?.[0] as Error;
    expect(sent).not.toBe(error);
    expect(sent).toMatchObject({ message: "boom", stack: error.stack });
    expect(Reflect.ownKeys(sent).sort()).toEqual([SENTRY_MARK, "message", "name", "stack"]);
    expect(Reflect.get(sent, SENTRY_MARK)).toBe(true);
  });

  it("with another value under a key the reporter wrote: a copy", () => {
    const reporter = bindMarking("sent");
    const error = new Error("boom");
    native.reportError(error);
    Object.assign(error, { sent: { email: "ana@example.com" } });
    native.reportError(error);
    expect(reporter.mock.calls[1]?.[0]).not.toBe(error);
  });

  it("shares Sentry's mark with the original, which Sentry can meet by itself", () => {
    const reporter = bindMarking(SENTRY_MARK);
    const reported = new ResponseError(502, null);
    native.reportError(reported);
    expect(Reflect.get(reported, SENTRY_MARK)).toBe(true);

    const met = Object.defineProperty(new ResponseError(502, null), SENTRY_MARK, { value: true });
    const seen = vi.fn((error: unknown) => Reflect.get(error as object, SENTRY_MARK) as unknown);
    bindErrorReporter(seen);
    native.reportError(met);
    expect(seen).toHaveReturnedWith(true);
    expect(reporter).toHaveBeenCalledOnce();
  });

  it("that Sentry met first and has only its text: goes out as itself", () => {
    const reporter = bind();
    const met = Object.defineProperty(new Error("boom"), SENTRY_MARK, { value: true });
    native.reportError(met);
    expect(reporter.mock.calls[0]?.[0]).toBe(met);
  });

  it("with data under the mark's name: the data is not taken for the mark", () => {
    const reporter = bind();
    native.reportError(Object.assign(new Error("boom"), { [SENTRY_MARK]: { email: "ana@example.com" } }));
    expect(Reflect.ownKeys(reporter.mock.calls[0]?.[0] as Error).sort()).toEqual(["message", "name", "stack"]);
  });

  it("after another error linked it: still the object of its own report", () => {
    const reporter = bindMarking(Symbol("sent"));
    const inner = new ResponseError(502, null);
    native.reportError(inner);
    native.reportError(new Error("outer", { cause: inner }));
    native.reportError(inner);
    expect(reporter.mock.calls[2]?.[0]).toBe(reporter.mock.calls[0]?.[0]);
  });

  it("keeps the mark of a reporter that threw after it", () => {
    const reporter = vi.fn((error: unknown) => {
      Object.assign(error as object, { sent: true });
      throw new Error("reporter down");
    });
    bindErrorReporter(reporter);
    const error = new Error("boom");
    expect(() => native.reportError(error)).toThrow("reporter down");
    expect(() => native.reportError(error)).toThrow("reporter down");
    expect(reporter.mock.calls.map(([sent]) => sent as unknown)).toEqual([error, error]);
    expect(reporter.mock.calls[1]?.[0]).toBe(error);
  });

  it("frozen: unmarked and sent again every time, as on the web", () => {
    const reporter = bindMarking(SENTRY_MARK);
    const frozen = Object.freeze(new ResponseError(502, null));
    native.reportError(frozen);
    native.reportError(frozen);
    const [first, second] = reporter.mock.calls.map(([sent]) => sent as Error);
    expect(second).not.toBe(first);
    expect(second).toMatchObject({ message: "status 502" });
  });

  it("after the reporter froze what it got: goes out without throwing", () => {
    const reporter = vi.fn((error: unknown) => void Object.freeze(error));
    bindErrorReporter(reporter);
    const error = new ResponseError(502, null);
    native.reportError(error);
    Object.setPrototypeOf(Object.assign(error, { message: "changed" }), TypeError.prototype);
    native.reportError(error);
    expect(reporter).toHaveBeenCalledTimes(2);
    expect(reporter.mock.calls[1]?.[0]).toBe(reporter.mock.calls[0]?.[0]);
  });

  it("a thrown object is data: it goes out scrubbed, afresh each time, as on the web", () => {
    const reporter = bindMarking(SENTRY_MARK);
    const thrown = { code: 1, email: "ana@example.com" };
    native.reportError(thrown);
    native.reportError(thrown);
    expect(reporter.mock.calls[1]?.[0]).not.toBe(reporter.mock.calls[0]?.[0]);
    expect(reporter.mock.calls[1]?.[0]).toMatchObject({ code: 1, email: "[redacted]" });
  });
});

describe("a message, stack or name that is not text", () => {
  const FIELDS = ["message", "stack", "name"] as const;
  const VALUES: [kind: string, value: unknown, text: string][] = [
    ["a number", 42, "42"],
    ["zero", 0, "0"],
    ["a boolean", false, "false"],
    ["a bigint", 5n, "5"],
    ["a symbol", Symbol("s"), "Symbol(s)"],
    ["null", null, ""],
    ["undefined", undefined, ""],
    ["an object", { email: "ana@example.com" }, "[not text]"],
    ["an object that says how it reads", { toString: () => "ana@example.com" }, "[not text]"],
    ["a function", () => "ana@example.com", "[not text]"],
    ["an object holding something else as its error", { error: { message: { email: "ana@example.com" } } }, "[not text]"],
    ["an object holding no error", { error: null }, "[not text]"],
  ];

  it.each(FIELDS.flatMap((field) => VALUES.map(([kind, value, text]) => [field, kind, value, text] as const)))(
    "%s: %s",
    (field, _kind, value, text) => {
      const reporter = bind();
      const error = new Error("boom");
      const { message, stack, name } = error;
      Object.defineProperty(error, field, { value, configurable: true, writable: true });
      native.reportError(error);
      const sent = reporter.mock.calls[0]?.[0] as Error;
      // A missing stack leaves nothing to take off, so the error goes out as itself.
      const expected = field === "stack" && value === undefined ? undefined : text;
      expect({ message: sent.message, stack: sent.stack, name: sent.name }).toEqual({ message, stack, name, [field]: expected });
    },
  );

  it.each(["stack", "name"] as const)("a %s holding an error is no message", (field) => {
    const reporter = bind();
    native.reportError(Object.defineProperty(new Error("boom"), field, { value: { error: { message: "inner" } } }));
    expect(reporter.mock.calls[0]?.[0]).toMatchObject({ message: "boom", [field]: "[not text]" });
  });

  it("a message holding an error's: that text, for the reporter and for the noise rules", () => {
    const reporter = bind();
    const holding = (text: string): Error =>
      Object.defineProperty(new Error("boom"), "message", { value: { error: { message: text } } });
    native.reportError(holding("inner"));
    expect(reporter.mock.calls[0]?.[0]).toMatchObject({ message: "inner" });

    native.reportError(holding("Failed to fetch dynamically imported module"));
    expect(reporter).toHaveBeenCalledOnce();
  });

  it.each([
    ["whose error throws when it is read", trap({}, "error")],
    ["that is a revoked proxy", revoked({})],
  ])("a message %s: marked", (_kind, value) => {
    const reporter = bind();
    native.reportError(Object.defineProperty(new Error("boom"), "message", { value }));
    expect(reporter.mock.calls[0]?.[0]).toMatchObject({ message: "[unreadable]" });
  });
});

describe("a value that throws when it is read", () => {
  it.each<[string, () => Error]>([
    ["a property of the error", () => trap(new Error("boom"), "body")],
    ["a property of its answer", () => new ResponseError(502, trap({}, "email"))],
    ["a revoked proxy as its answer", () => new ResponseError(502, revoked({}))],
    ["a property of its cause", () => new Error("boom", { cause: trap(new Error("inner"), "body") })],
    ["its cause", () => trap(new Error("boom"), "cause")],
    ["a revoked proxy as its cause", () => new Error("boom", { cause: revoked(new Error("inner")) })],
    ["its list of errors", () => trap(new Error("boom"), "errors")],
    ["its count of frames", () => trap(new Error("boom"), "framesToPop")],
  ])("%s: the error and the crash still go out, with their text", (_where, make) => {
    const reporter = bind();
    const error = make();
    native.reportError(error, { operation: "GET orders" });
    native.reportRouteCrash(error, "\n in Page");

    expect(reporter).toHaveBeenCalledTimes(2);
    for (const [sent] of reporter.mock.calls) {
      expect(sent).toMatchObject({ message: error.message, stack: error.stack });
      expect(() => reachable(sent)).not.toThrow();
    }
    expect(reporter.mock.calls[0]?.[1]).toEqual({ operation: "GET orders", level: "error" });
  });

  it("keeps the other errors of a list with one that cannot be read", () => {
    const reporter = bind();
    const several = new AggregateError([new Error("first"), new Error("second")], "all failed");
    trap(several.errors, "0");
    native.reportError(several);
    expect((reporter.mock.calls[0]?.[0] as AggregateError).errors).toEqual([new Error("second")]);
  });

  it.each(["message", "stack", "name"] as const)("the error's own %s: marked, and the rest kept", (key) => {
    const reporter = bind();
    const plainError = new TypeError("boom");
    const { message, stack, name } = plainError;
    native.reportError(trap(plainError, key));
    expect(reporter.mock.calls[0]?.[0]).toMatchObject({ message, stack, name, [key]: "[unreadable]" });
  });

  it("a proxy that throws on everything, as the error, as a thrown object and in the detail", () => {
    const reporter = bind();
    const refuse = (): never => {
      throw new Error("refused");
    };
    const hostile = new Proxy(new Error("boom"), { get: refuse, getPrototypeOf: refuse, ownKeys: refuse });
    const halfHostile = new Proxy(new Error("boom"), { get: refuse, ownKeys: refuse });
    native.reportError(hostile, { operation: "GET orders", held: hostile });
    native.reportRouteCrash(revoked({}));
    native.reportError(halfHostile);
    native.reportWarning("w", revoked({}) as Record<string, unknown>);

    expect(reporter).toHaveBeenNthCalledWith(1, "[unreadable]", {
      operation: "GET orders",
      held: "[unreadable]",
      level: "error",
    });
    expect(reporter.mock.calls[1]?.[0]).toBe("[unreadable]");
    expect(reporter.mock.calls[2]?.[0]).toBeInstanceOf(Error);
    expect(reporter.mock.calls[2]?.[0]).toMatchObject({ message: "[unreadable]" });
    expect(reporter).toHaveBeenNthCalledWith(4, "w", { detail: "[unreadable]", level: "warning" });
  });

  it("an error whose class is refused after it was recognised: sent as a plain error", () => {
    const reporter = bind();
    // The first two answers are the noise filter's and the scrub's `instanceof`.
    const getPrototypeOf = vi.fn<() => object>(() => {
      throw new Error("refused");
    });
    getPrototypeOf.mockReturnValueOnce(TypeError.prototype).mockReturnValueOnce(TypeError.prototype);
    native.reportError(new Proxy(new ResponseError(502, null), { getPrototypeOf }));
    expect(reporter.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    expect(reporter.mock.calls[0]?.[0]).toMatchObject({ message: "status 502" });
    expect(getPrototypeOf).toHaveBeenCalledTimes(3);
  });

  it("a property of a thrown object, of the detail and of a breadcrumb in it: marked, and the rest kept", () => {
    const reporter = bind();
    const crumb = trap({ category: "fetch" }, "data");
    native.reportError(trap({ code: "X1" }, "reason"), trap({ step: "pay", user: trap({ id: "u1" }, "email"), breadcrumbs: [crumb] }, "order"));

    expect(reporter).toHaveBeenCalledExactlyOnceWith(
      { code: "X1", reason: "[unreadable]" },
      {
        step: "pay",
        user: { id: "u1", email: "[redacted]" },
        breadcrumbs: [{ category: "fetch", data: "[unreadable]" }],
        order: "[unreadable]",
        level: "error",
      },
    );
  });

  it("a value of the context: that one is skipped, set by the call or by the hook", () => {
    const reporter = bind();
    native.setObservabilityContext({ tenant: "acme" });
    native.setObservabilityContext(trap({ role: "WAITER" }, "tenant"));
    const noText = Object.create(null) as boolean;
    native.setObservabilityContext({ impersonating: noText });
    renderHook(() => native.useObservabilityContext(trap({ impersonatedStore: "loja-um" }, "role")));
    native.reportWarning("w");

    expect(reporter).toHaveBeenCalledExactlyOnceWith("w", {
      level: "warning",
      tags: { tenant: "acme", role: "WAITER", impersonated_store: "loja-um" },
    });
  });

  it("inside a host's classifier: the report goes out", () => {
    const reporter = bind();
    native.setErrorClassifiers({ isIgnorableResponse: (error) => (error as ResponseError).status === 400 });
    native.reportError(trap(new Error("boom"), "status"));
    expect(reporter).toHaveBeenCalledOnce();
  });

  it("a frozen error, whose copy is not", () => {
    const reporter = bind();
    const frozen = Object.freeze(new ResponseError(502, Object.freeze({ email: "ana@example.com" })));
    native.reportError(frozen, Object.freeze({ operation: "GET orders" }));
    expect(reporter.mock.calls[0]?.[0]).toMatchObject({ message: "status 502", stack: frozen.stack });
    expect(Object.isFrozen(reporter.mock.calls[0]?.[0])).toBe(false);
  });

  it("leaves a throw of the reporter itself to the host, as the web does", () => {
    bindErrorReporter(() => {
      throw new Error("reporter down");
    });
    expect(() => native.reportError(new Error("boom"))).toThrow("reporter down");
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources and package.json) and never write: the
   assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */
const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** The code alone: a word in a comment is neither an import nor a read. */
const codeOf = (file: string): string => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

/** Every module reached from `file` through relative imports, types included, and every bare specifier. */
function closure(file: string, files = new Set<string>(), bare = new Set<string>()): { files: Set<string>; bare: Set<string> } {
  if (files.has(file)) return { files, bare };
  files.add(file);
  for (const match of codeOf(file).matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
    const spec = match[1] ?? "";
    if (!spec.startsWith(".")) {
      bare.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = [".ts", ".tsx", "/index.ts"].map((ext) => stem + ext).find((path) => existsSync(path));
    if (!next) throw new Error(`${file} imports ${spec}, which is not there`);
    closure(next, files, bare);
  }
  return { files, bare };
}

describe("what the react-native build of the root reaches", () => {
  const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
    exports: Record<string, string | Record<string, string>>;
  };

  it("declares a react-native condition, first, and the web build as the default", () => {
    expect(Object.entries(pkg.exports["."] ?? {})).toEqual([
      ["react-native", "./src/index.native.ts"],
      ["default", "./src/index.ts"],
    ]);
  });

  it("declares one on ./react, first, and the web build as the default", () => {
    expect(Object.entries(pkg.exports["./react"] ?? {})).toEqual([
      ["react-native", "./src/react/index.native.ts"],
      ["default", "./src/react/index.ts"],
    ]);
  });

  it("leaves the self-check page, which is web-only, without one", () => {
    expect(pkg.exports["./self-check"]).toBe("./src/react/self-check.tsx");
  });

  it("reaches React and pure modules alone: no web root, no SDK, no browser global", () => {
    const reached = closure(join(pkgRoot, "src/index.native.ts"));
    expect([...reached.bare]).toEqual(["react"]);
    expect([...reached.files].map((file) => file.slice(pkgRoot.length + 1)).sort()).toEqual([
      "src/bare-address.ts",
      "src/config.ts",
      "src/context.ts",
      "src/index.native.ts",
      "src/noise.ts",
      "src/report-port.ts",
      "src/scrub-error.ts",
      "src/scrub-url.native.ts",
      "src/scrub.ts",
      "src/span-rule.ts",
    ]);
    for (const file of reached.files) {
      // Without its strings too: `"document"` is a redacted key, not a read.
      expect(codeOf(file).replace(/"[^"\n]*"/g, '""')).not.toMatch(/\b(window|document|navigator|location|localStorage|sessionStorage|globalThis)\b/);
    }
  });

  // The native reading weighs about 1 KB brotli, which the web has the browser for (FUT-9371). `closure`
  // knows no platform extension, so this also holds for a tool that takes the condition without them.
  it.each([
    ["src/index.native.ts", ["src/bare-address.ts", "src/scrub-url.native.ts"]],
    ["src/index.ts", ["src/scrub-url.ts"]],
    ["src/react/index.ts", ["src/scrub-url.ts"]],
    ["src/service-worker/index.ts", ["src/scrub-url.ts"]],
  ])("%s reads addresses with its own runtime's file alone", (entry, readers) => {
    const reached = [...closure(join(pkgRoot, entry)).files].map((file) => file.slice(pkgRoot.length + 1));
    expect(reached.filter((file) => /\/(bare-address|scrub-url)\b/.test(file)).sort()).toEqual(readers);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
