import type { NetworkRolesCopy } from '../network-team/roles-copy';

/** The words the store's Equipe and Papéis add for a store in a network. */
export interface StoreChainCopy {
  search: string;
  nobodyFound: string;
  /** "Da loja". */
  ownSection: string;
  /** "Da rede", on both screens. */
  chainSection: string;
  /** Under "Da rede" on Equipe. */
  chainHint: string;
  /** The network's own place: "Toda a rede". */
  root: string;
  /** A group's place: "Belo Horizonte inteira". */
  group: (name: string) => string;
  access: (place: string, roles: string) => string;
  /** On "Convidar pessoa" and "Editar". */
  onlyHere: (store: string) => string;
  othersUnchanged: string;
  loading: string;
  loadFailed: string;
  retry: string;
  roles: {
    /** "Só da <loja>". */
    ownBlock: (store: string) => string;
    chainHint: string;
    /** On a store's own role, and on "Novo papel". */
    onlyInStore: (store: string) => string;
    /** On a chain role opened with "Ver" (R-P9). */
    askContact: (contact: string, store: string) => string;
    /** The list's and the panel's words. */
    base: NetworkRolesCopy;
  };
}
