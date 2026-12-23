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

    const [answer, wrapped, several, thrown] = reporter.mock.calls.map(([error]) => error as unknown);
    const redacted = { code: "REFUSED", [field]: "[redacted]" };
    expect((answer as ResponseError).body).toEqual(redacted);
    expect(((wrapped as Error).cause as ResponseError).body).toEqual(redacted);
    expect(((several as AggregateError).errors[0] as ResponseError).body).toEqual(redacted);
    expect(thrown).toEqual(redacted);
  });

  it("a query string in the url a request is reported with", () => {
    const reporter = bind();
    native.reportError(new Error("failed"), { url: "https://api.example.com/orders/o1?token=tok-123#x" });
    expect(reporter.mock.calls[0]?.[1]).toEqual({ url: "https://api.example.com/orders/o1", level: "error" });
  });
});

describe("the error handed over in place of one that carries data", () => {
  it("keeps its class, name, message, stack and safe fields, and leaves the original alone", () => {
    const reporter = bind();
    const original = new ResponseError(502, { email: "ana@example.com" });
    native.reportError(original);

    const sent = reporter.mock.calls[0]?.[0] as ResponseError;
    expect(sent).toBeInstanceOf(ResponseError);
    expect(sent).toMatchObject({ name: "ResponseError", message: "status 502", status: 502 });
    expect(sent.stack).toBe(original.stack);
    expect(original.body).toEqual({ email: "ana@example.com" });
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

  it("leaves the web-only entries without one", () => {
    expect(pkg.exports["./react"]).toBe("./src/react/index.ts");
    expect(pkg.exports["./self-check"]).toBe("./src/react/self-check.tsx");
  });

  it("reaches React and pure modules alone: no web root, no SDK, no browser global", () => {
    const reached = closure(join(pkgRoot, "src/index.native.ts"));
    expect([...reached.bare]).toEqual(["react"]);
    expect([...reached.files].map((file) => file.slice(pkgRoot.length + 1)).sort()).toEqual([
      "src/config.ts",
      "src/context.ts",
      "src/index.native.ts",
      "src/noise.ts",
      "src/report-port.ts",
      "src/scrub-error.ts",
      "src/scrub.ts",
      "src/span-rule.ts",
    ]);
    for (const file of reached.files) {
      // Without its strings too: `"document"` is a redacted key, not a read.
      expect(codeOf(file).replace(/"[^"\n]*"/g, '""')).not.toMatch(/\b(window|document|navigator|location|localStorage|sessionStorage|globalThis)\b/);
    }
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
