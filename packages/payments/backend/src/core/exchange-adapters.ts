import {
  currentExchangeContext,
  emitExchange,
  enableExchangeContext,
  tenantOf,
  withExchangeContext,
  type ExchangeCapture,
  type ExchangeContext,
  type PaymentsIntegrationLog,
} from './exchange-log';
import type { PaymentProviderAdapter } from './provider';
import type { ProviderRegistry } from './registry';

/**
 * WHICH operation a wire call belongs to, and WHOSE it is (FUT-572).
 *
 * A logged registry hands out adapters whose provider-facing methods each run
 * in an exchange context naming the provider, the operation and the ids the
 * call's arguments carry. The wire calls underneath (`recordedFetch`, the mTLS
 * transport) are collected while the method runs and emitted once it settles,
 * so a charge's create carries the provider charge id its ANSWER minted: one
 * timeline query by `charge` or by `order` finds the create, the probe, every
 * refresh, the cancel and the refund.
 *
 * Names: `charge.create`, `charge.refresh`, `charge.probe`, `charge.cancel`,
 * `charge.capture`, `refund`, `credential.verify`, `oauth.begin`,
 * `oauth.complete`, `oauth.refresh`, `oauth.revoke`, `vault.*`,
 * `webhook.verify` / `webhook.parse` (a provider that is asked back),
 * `debit.3ds-session`, `public-key.mint`, `installments.quote`, `apple-pay.*`.
 */

type Args = readonly unknown[];
type Correlate = (args: Args) => Record<string, string>;

const none: Correlate = () => ({});
const byChargeId: Correlate = ([id]) => idsOf({ charge: id });

function idsOf(candidates: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [kind, value] of Object.entries(candidates)) {
    if (typeof value === 'string' && value !== '') out[kind] = value;
  }
  return out;
}

function field(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
}

const fromChargeInput: Correlate = ([input]) =>
  idsOf({ order: field(input, 'reference'), idempotency: field(input, 'idempotencyKey') });

interface Operation {
  readonly name: string;
  readonly correlate: Correlate;
}

const op = (name: string, correlate: Correlate = none): Operation => ({ name, correlate });

const TOP_LEVEL: Readonly<Record<string, Operation>> = {
  verifyCredentials: op('credential.verify'),
  createCharge: op('charge.create', fromChargeInput),
  getCharge: op('charge.refresh', byChargeId),
  findChargeByReference: op('charge.probe', ([reference]) => idsOf({ order: reference })),
  cancelCharge: op('charge.cancel', byChargeId),
  captureCharge: op('charge.capture', byChargeId),
  refund: op('refund', ([input]) => idsOf({ charge: field(input, 'providerChargeId') })),
};

const NESTED: Readonly<Record<string, Readonly<Record<string, Operation>>>> = {
  oauth: {
    buildAuthorizeUrl: op('oauth.begin'),
    exchangeCode: op('oauth.complete'),
    refresh: op('oauth.refresh'),
    revoke: op('oauth.revoke'),
  },
  vault: { begin: op('vault.begin'), complete: op('vault.complete'), forget: op('vault.forget') },
  webhook: { verify: op('webhook.verify'), parse: op('webhook.parse') },
  debit: { createSession: op('debit.3ds-session') },
  browserKey: { mint: op('public-key.mint') },
  installments: { quote: op('installments.quote') },
  applePay: { requestCsr: op('apple-pay.csr'), activateCertificate: op('apple-pay.activate') },
};

/** The ids an operation's ANSWER adds: a snapshot names its charge and order. */
function idsOfResult(result: unknown): Record<string, string> {
  return idsOf({
    charge: field(result, 'providerChargeId'),
    order: field(result, 'reference'),
    refund: field(result, 'providerRefundId'),
  });
}

/**
 * Holds the operation's wire calls until it settles. A call still made after
 * that (work the adapter left running) is emitted on its own, under the ids
 * the operation's arguments named.
 */
function collectorFor(): { add(capture: Promise<ExchangeCapture>): void; settle(context: ExchangeContext, result?: unknown): void } {
  const pending: Promise<ExchangeCapture>[] = [];
  let late: ((capture: Promise<ExchangeCapture>) => void) | null = null;
  const emitAll = (captures: Promise<ExchangeCapture>[], context: ExchangeContext, extra: Record<string, string>) =>
    void Promise.allSettled(captures).then((settled) => {
      for (const entry of settled) {
        if (entry.status === 'fulfilled') emitExchange(context, entry.value, extra);
      }
    });
  return {
    add: (capture) => (late ? late(capture) : pending.push(capture)),
    settle(context, result) {
      // Ids the operation's arguments named win over what its answer echoes.
      const extra = { ...idsOfResult(result), ...context.correlation };
      late = (capture) => emitAll([capture], context, extra);
      if (pending.length > 0) emitAll(pending.splice(0), context, extra);
    },
  };
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null)?.then === 'function';
}

function correlationOf(operation: Operation, args: Args): Record<string, string> {
  try {
    return operation.correlate(args);
  } catch {
    return {};
  }
}

/** Run one adapter method in its exchange context; its result and errors are untouched. */
function runOperation(
  log: PaymentsIntegrationLog,
  integration: string,
  operation: Operation,
  call: () => unknown,
  args: Args,
): unknown {
  const collector = collectorFor();
  const outer = currentExchangeContext();
  const own: ExchangeContext = {
    log,
    integration,
    operation: operation.name,
    correlation: correlationOf(operation, args),
    collector,
  };
  const context: ExchangeContext = { ...outer, ...own, correlation: { ...outer?.correlation, ...own.correlation } };
  let result: unknown;
  try {
    result = withExchangeContext(own, call);
  } catch (error) {
    collector.settle(context);
    throw error;
  }
  if (!isThenable(result)) {
    collector.settle(context, result);
    return result;
  }
  return Promise.resolve(result).then(
    (value) => {
      collector.settle(context, value);
      return value;
    },
    (error: unknown) => {
      collector.settle(context);
      throw error;
    },
  );
}

const LOGGED = Symbol('payments.integrationLog');

type AnyFunction = (...args: unknown[]) => unknown;

/**
 * A frozen property must be returned as it is (a Proxy invariant): such an
 * adapter is simply not recorded rather than made to throw.
 */
function isFixed(object: object, property: string): boolean {
  const descriptor = Object.getOwnPropertyDescriptor(object, property);
  return descriptor !== undefined && descriptor.configurable === false && descriptor.writable === false;
}

interface LoggedShape {
  readonly operations: Readonly<Record<string, Operation>>;
  readonly nested: Readonly<Record<string, Readonly<Record<string, Operation>>>>;
  readonly log: PaymentsIntegrationLog;
  readonly integration: () => string;
}

/** What `object[property]` is handed out as: wrapped when it is an operation or a nested group. */
function loggedValue(object: object, property: string, value: unknown, shape: LoggedShape): unknown {
  const operation = shape.operations[property];
  if (operation && typeof value === 'function') {
    const method = value as AnyFunction;
    return (...args: unknown[]) =>
      runOperation(shape.log, shape.integration(), operation, () => method.apply(object, args), args);
  }
  const children = shape.nested[property];
  if (children && typeof value === 'object') {
    return loggedObject(value as object, { ...shape, operations: children, nested: {} });
  }
  return value;
}

function loggedObject<T extends object>(target: T, shape: LoggedShape): T {
  const cache = new Map<string, unknown>();
  return new Proxy(target, {
    get(object, property) {
      if (property === LOGGED) return true;
      const value: unknown = Reflect.get(object, property, object);
      if (typeof property !== 'string' || value === null || value === undefined || isFixed(object, property)) {
        return value;
      }
      if (!cache.has(property)) cache.set(property, loggedValue(object, property, value, shape));
      return cache.get(property);
    },
  });
}

/** One adapter whose provider exchanges are recorded on `log`. Idempotent. */
export function loggedAdapter(adapter: PaymentProviderAdapter, log: PaymentsIntegrationLog): PaymentProviderAdapter {
  if ((adapter as unknown as Record<symbol, unknown>)[LOGGED]) return adapter;
  return loggedObject(adapter, { operations: TOP_LEVEL, nested: NESTED, log, integration: () => adapter.name });
}

/**
 * The registry, with every adapter it hands out recorded on `log` — what a
 * host passes to the flows that call adapters outside the gateway: the
 * settings probe, OAuth connect, activation. `log` absent: the registry itself.
 */
export function withIntegrationLog<P extends string>(
  registry: ProviderRegistry<P>,
  log: PaymentsIntegrationLog | undefined,
): ProviderRegistry<P> {
  if (!log) return registry;
  enableExchangeContext();
  const adapters = new Map<string, PaymentProviderAdapter>();
  return {
    ...registry,
    names: registry.names,
    get(name) {
      const original = registry.get(name);
      const known = adapters.get(name);
      if (known) return known;
      const logged = loggedAdapter(original, log);
      adapters.set(name, logged);
      return logged;
    },
    has: (name): name is P => registry.has(name),
    urlSlugOf: (name) => registry.urlSlugOf(name),
    providerForUrlSlug: (slug) => registry.providerForUrlSlug(slug),
  };
}

function merchantOf(value: unknown): { kind: string; id: string } | null {
  const kind = field(value, 'kind');
  const id = field(value, 'id');
  return (kind === 'TENANT' || kind === 'PLATFORM') && typeof id === 'string' ? { kind, id } : null;
}

/**
 * Run `fn` with the merchant's tenant id on every exchange it records — what
 * a merchant-scoped service method (the gateway's, the settings probe's, the
 * OAuth connect's) does on entry. A pass-through while no recorder is set.
 */
export function inMerchantExchange<T>(merchant: unknown, fn: () => T, context: ExchangeContext = {}): T {
  const ref = merchantOf(merchant);
  if (!ref) return withExchangeContext(context, fn);
  return withExchangeContext({ ...context, tenantId: tenantOf(ref) }, fn);
}

/**
 * The service with each method whose first argument is a merchant run under
 * that merchant's tenant id. The service object keeps every property; each
 * method is still called on the ORIGINAL object, so `this` is unchanged.
 */
export function withMerchantExchanges<S extends object>(service: S): S {
  const wrapped = { ...service } as Record<string, unknown>;
  for (const [key, value] of Object.entries(service)) {
    if (typeof value !== 'function') continue;
    const method = value as AnyFunction;
    wrapped[key] = (...args: unknown[]) => inMerchantExchange(args[0], () => method.apply(service, args));
  }
  return wrapped as S;
}

/**
 * An activation step: its exchanges are named `activation.<operation>`
 * (`activation.charge.create`, `activation.refund`, `activation.charge.probe`)
 * under the merchant's tenant id, so the proof charge never reads as a buyer's.
 */
export function inActivationExchange<T>(merchant: unknown, fn: () => T): T {
  return inMerchantExchange(merchant, fn, { operationPrefix: 'activation' });
}
