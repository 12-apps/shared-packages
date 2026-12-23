/**
 * What the screens send and receive: the network routes' bodies, as the
 * screens read them.
 *
 * The answers' shapes are the routes' own (`TenantNetworkTree`,
 * `TenantNetworkProblem`, `TenantNetworkBulkResult` from
 * `@12-apps/tenant/network`); this file adds only what the server half has no
 * name for: the rows a write sends, the delete's answer, the envelope and the
 * client. The host hands the screens a {@link TenantNetworkClient} that speaks
 * to the routes (its own fetch, its own base path, its own session); the
 * screens never build a URL.
 */
import type {
  TenantNetworkBulkResult,
  TenantNetworkProblem,
  TenantNetworkProblemCode,
  TenantNetworkTree,
  TenantNetworkTreePlace,
  TenantPlaceKind,
} from './index';

export type {
  TenantNetworkBulkResult,
  TenantNetworkProblem,
  TenantNetworkProblemCode,
  TenantNetworkTree,
  TenantNetworkTreePlace,
  TenantPlaceKind,
};

/** A row with an `id` changes that place: only the keys it carries. */
export interface TenantNetworkPatchRow {
  readonly id: string;
  readonly name?: string;
  readonly code?: string | null;
  readonly parentId?: string;
}

/** A row without an `id` creates a place. */
export interface TenantNetworkCreateRow {
  readonly kind: 'group' | 'unit';
  readonly parentId: string;
  readonly name: string;
  readonly address: string;
  readonly code?: string | null;
  readonly contactEmail?: string;
}

export type TenantNetworkWriteRow = TenantNetworkPatchRow | TenantNetworkCreateRow;

/** `POST /network/places/bulk`'s body. */
export interface TenantNetworkWriteBody {
  readonly rows: readonly TenantNetworkWriteRow[];
  readonly validateOnly?: boolean;
}

/** `DELETE /network/places/:id`'s `data`: every place it removed. */
export interface TenantNetworkDeleteResult {
  readonly deleted: readonly string[];
}

/** `GET /network/address`'s query: whether `address` is free below `parentId`. */
export interface TenantNetworkAddressQuery {
  readonly parentId: string;
  readonly address: string;
  /** The place being edited, which may keep its own address. */
  readonly exceptId?: string;
}

/** `GET /network/address`'s `data`. Advisory: the create checks it again. */
export interface TenantNetworkAddressCheck {
  readonly address: string;
  readonly free: boolean;
}

/**
 * An endpoint's answer: its `data`, or its refusal with the HTTP status, the
 * problems and (on a 409 `confirm-required`) the ids the delete would take.
 * A body with no problems (a 5xx) arrives with `problems: []`.
 */
export type TenantNetworkAnswer<T> =
  | { readonly ok: true; readonly data: T }
  | {
      readonly ok: false;
      readonly status: number;
      readonly problems: readonly TenantNetworkProblem[];
      readonly ids?: readonly string[];
    };

/**
 * The calls the screens make. Each resolves with the endpoint's answer and
 * rejects ONLY when no answer came (the network dropped it): the screens tell
 * those two apart.
 */
export interface TenantNetworkClient {
  readTree(): Promise<TenantNetworkAnswer<TenantNetworkTree>>;
  writePlaces(body: TenantNetworkWriteBody): Promise<TenantNetworkAnswer<TenantNetworkBulkResult>>;
  deletePlace(id: string, options: { readonly confirm: boolean }): Promise<TenantNetworkAnswer<TenantNetworkDeleteResult>>;
  /**
   * `GET /network/address`: the live check under a new store's address.
   * Required when the host passes `stores` (the store panels), unused without.
   */
  checkAddress?(query: TenantNetworkAddressQuery): Promise<TenantNetworkAnswer<TenantNetworkAddressCheck>>;
}
