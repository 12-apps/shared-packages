import type {
  NetworkRoleRecord,
  NetworkRolesPort,
  NetworkRolesViewer,
} from '../network-team/roles-types';
import type { NetworkErrorReporter, NetworkPerson, NetworkPlace } from '../network-team/types';

/**
 * What one store's Equipe and Papéis read about the chain above it (contract
 * R-Q8 to R-P10). The host's endpoints implement {@link StoreChainPort}.
 */
export interface StoreChainSnapshot {
  /** The store these screens are on. */
  storeId: string;
  /** The store and every place above it. */
  places: readonly NetworkPlace[];
  /** Every role the store may see by name; holders are this store's people only. */
  roles: readonly NetworkRoleRecord[];
  viewer: Pick<NetworkRolesViewer, 'permissions'>;
  /** Who works here through an access above the store, with those accesses. */
  people: readonly NetworkPerson[];
  /** The `userId`s of people who also have an access in another store. */
  elsewhere: readonly string[];
  /** Who holds `roles:manage` at the root: whom to ask about a chain role. */
  rolesContact: string;
}

export interface StoreChainPort extends Omit<NetworkRolesPort, 'load'> {
  /** Null for a store in no network: both screens stay as they are. */
  load(): Promise<StoreChainSnapshot | null>;
  /**
   * The host's error reporter: a failed chain read reaches it once, as
   * `store-chain-load`, after the screen shows it failed. The plan's refusal
   * (402) is the upsell, never reported.
   */
  onError?: NetworkErrorReporter | undefined;
}
