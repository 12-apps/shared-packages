// FUT-8347: replace with the package's exported types once merged
/**
 * The network endpoints' HTTP shapes, as the screens read them.
 *
 * The endpoints (`GET /network/tree`, `POST /network/places/bulk`,
 * `DELETE /network/places/:id`) are built by FUT-8347, which is not on main
 * yet; these mirror its bodies field for field so that a rebase onto it
 * replaces this one file and nothing else. The host hands the screens a
 * {@link TenantNetworkClient} that speaks to those endpoints (its own fetch,
 * its own base path, its own session); the screens never build a URL.
 */

/** What a place in the network is. */
export type TenantNetworkPlaceKind = 'network' | 'group' | 'unit';

/** One place as `GET /network/tree` serves it. */
export interface TenantNetworkTreePlace {
  readonly id: string;
  /** `null` for a network: the top of its own tree. */
  readonly parentId: string | null;
  readonly kind: TenantNetworkPlaceKind;
  readonly name: string;
  readonly address: string;
  readonly code: string | null;
  /** Whether the caller may change this place (a permission AT the place). */
  readonly canManage: boolean;
}

/** `GET /network/tree`'s `data`: the places, shallowest first. */
export interface TenantNetworkTree {
  readonly places: readonly TenantNetworkTreePlace[];
  /** The server cut the list at its cap: some places are not in it. */
  readonly truncated: boolean;
}

/** The codes a refusal names; an unknown one is read as `invalid`. */
export type TenantNetworkProblemCode =
  | 'unknown-place'
  | 'invalid'
  | 'code-taken'
  | 'address-taken'
  | 'kind'
  | 'not-a-group'
  | 'has-units'
  | 'confirm-required'
  | 'cycle'
  | 'moved'
  | 'invalid-id'
  | 'forbidden'
  | 'other-network';

/** One refusal: where (`rows[0].name`, `id`, `parentId`), which, and the server's sentence. */
export interface TenantNetworkProblem {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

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

/** `POST /network/places/bulk`'s `data`, one result per row in order. */
export interface TenantNetworkWriteResult {
  readonly validateOnly: boolean;
  readonly results: readonly {
    readonly index: number;
    readonly id: string;
    readonly action: 'created' | 'updated' | 'unchanged';
  }[];
}

/** `DELETE /network/places/:id`'s `data`: every place it removed. */
export interface TenantNetworkDeleteResult {
  readonly deleted: readonly string[];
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
  writePlaces(body: TenantNetworkWriteBody): Promise<TenantNetworkAnswer<TenantNetworkWriteResult>>;
  deletePlace(id: string, options: { readonly confirm: boolean }): Promise<TenantNetworkAnswer<TenantNetworkDeleteResult>>;
}
