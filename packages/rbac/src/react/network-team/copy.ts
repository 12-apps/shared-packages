import type { CategorySelectCopy } from '@12-apps/ui/copy';

/**
 * Every sentence of the Equipe da rede screen. REQUIRED host config with no
 * defaults (the package's copy rule): the host passes
 * `PT_BR_NETWORK_TEAM_COPY` or `EN_US_NETWORK_TEAM_COPY`, or its own words.
 */
export interface NetworkTeamCopy {
  title: string;
  tabs: { people: string; roles: string; ariaLabel: string };
  /** Tabs' close glyph name, which `@12-apps/ui` requires; no tab here closes. */
  closeTabLabel: string;
  inviteAction: string;
  search: string;
  /** The place filter with nothing picked: "Unidades: todas". */
  allPlaces: string;
  /** The place picker's own words (`@12-apps/ui` CategorySelect). */
  placePicker: CategorySelectCopy;
  view: { byPerson: string; byPlace: string; ariaLabel: string };
  /** What the root reads in a chip and a block: "Toda a rede". */
  root: string;
  edit: string;
  /** "+2": the chips past the first 3. */
  moreChips: (count: number) => string;
  /** One chip: "<lugar> · <papel>". */
  chip: (place: string, roles: string) => string;
  nobodyFound: string;
  loading: string;
  loadFailed: string;
  retry: string;
  /**
   * The read's answer for a place in no network (FUT-8315): final, so it is
   * said as such, with no retry.
   */
  noNetwork: string;
  /**
   * The team the root's plan withholds (FUT-8315): what the plan would give,
   * and the one action that offers it, on a tap only. `title` heads the
   * locked state under the page's own title, so it never repeats it ("Disponível
   * em outro plano", U4).
   */
  locked: { title: string; body: string; action: string };
  invite: {
    sent: (dayMonth: string) => string;
    expired: (dayMonth: string) => string;
    showMore: (count: number) => string;
    showLess: string;
  };
  block: {
    /** "2 pessoas", "1 pessoa", "Ninguém só daqui" (0). */
    people: (count: number) => string;
    /** " · mais 2 de cima: Marina, Tomás" — `names` already cut to two, `more` when there were more. */
    fromAbove: (count: number, names: readonly string[], more: boolean) => string;
  };
  panel: {
    close: string;
    inviteTitle: string;
    email: string;
    emailPlaceholder: string;
    scope: string;
    where: string;
    roles: string;
    managementRoles: string;
    storesRoles: string;
    storeRoles: string;
    ownStoreRoles: (store: string) => string;
    roleGoneAtStores: (role: string) => string;
    roleGoneHere: (role: string) => string;
    addAccess: string;
    removeAccess: string;
    rootNote: string;
    /** Under an access at a place the viewer does not manage: shown, never changed here (R-Q5). */
    lockedNote: string;
    save: string;
    send: string;
    resend: string;
    cancelInvite: string;
    /** A save the answer of which never came back. */
    lostAnswer: string;
    /** "Enviar convite" again for an address the list already has an invite for. */
    alreadyInvited: string;
    /** Over a write the server refused: nothing was saved. */
    refusedTitle: string;
    /** Over a lost answer: the write may have been saved. */
    lostTitle: string;
  };
  notices: {
    saved: string;
    inviteSent: string;
    inviteResent: string;
    inviteCancelled: string;
  };
}
