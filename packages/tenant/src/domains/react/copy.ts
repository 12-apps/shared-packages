/**
 * The words of the custom-domains screen: ALL of them are the host's. The
 * package names each key and its kind (`text`, or `sentence`: a function that
 * writes the whole sentence, so a language's grammar stays the host's), and
 * `createDomainsScreen` refuses a pack missing one.
 *
 * Two groups on purpose: both say "remove from the list" and "what removing
 * costs", in different words, and the row uses the PAIR's. Flattening them
 * would silently swap sentences.
 */

/** The records, the statuses, the empty state and the row's own buttons. */
export interface TenantDomainRecordsCopy {
  readonly awaitingVerification: string;
  readonly verificationFailed: string;
  readonly verified: string;
  readonly active: string;
  readonly disabled: string;
  /** An ACTIVE domain whose DNS answers elsewhere: the status word, qualified. */
  dnsNotHereYet(base: string): string;
  /** The removal confirmation's title. */
  readonly removeTitle: string;
  /** The field's placeholder, also the example address of the empty state. */
  readonly placeholder: string;
  readonly emptyTitle: string;
  readonly emptyBody: string;
  readonly recordType: string;
  readonly recordName: string;
  readonly recordValue: string;
  /** Step 1 for a lone subdomain: the TXT record. */
  readonly txtStep: string;
  readonly kindApex: string;
  readonly kindSubdomain: string;
  /** Marks the kind the row's own address is. */
  readonly yourCase: string;
  apexGuide(example: string): string;
  subdomainGuide(example: string, label: string): string;
  /** The kind the row is NOT: an offer, never an order. */
  otherApexGuide(example: string): string;
  otherSubdomainGuide(example: string, label: string): string;
  fullNameFallback(fqdn: string): string;
  pointWithRecord(recordType: string): string;
  readonly pointWithRecords: string;
  recordLabel(recordType: string): string;
  readonly notPointedWarning: string;
  readonly copyValue: string;
  readonly copiedValue: string;
  copyValueLabel(value: string): string;
  /** The verify button. */
  readonly verifyAction: string;
  /** The remove button, and its confirmation's button. */
  readonly removeAction: string;
}

/** The root + `www` pair, the principal address and the removed list. */
export interface TenantDomainPairCopy {
  pairAnnouncement(root: string, www: string): { before: string; and: string; after: string };
  pairName(root: string): string;
  readonly principalQuestion: string;
  readonly principalRootPhone: string;
  readonly principalWwwPhone: string;
  readonly principalChangeActive: string;
  /**
   * A pair whose `www.` goes through an edge, while that `www.` does not answer
   * here yet: which address will be the main one once it does. OPTIONAL: a
   * pack without it shows no such line.
   */
  edgePrincipalPending?(www: string): string;
  readonly txtStepPair: string;
  readonly txtStepPairPhone: string;
  readonly pointBothNames: string;
  readonly replaceOldRecords: string;
  readonly replaceOldRecordsPhone: string;
  answersAt(principal: string): { before: string; after: string };
  redirectsFrom(other: string | null, platform: boolean): { before: string; after: string };
  otherNamePhone(principal: 'root' | 'www'): string;
  removedTitle(count: number): string;
  removedLine(date: string, by: string | null): string;
  readonly restore: string;
  /** The language the removal date is written in (a BCP 47 tag). */
  readonly locale: string;
  readonly removeFromList: string;
  readonly removeConsequence: string;
}

/**
 * An ACTIVE domain's checks and its re-verify answers (FUT-6499). The whole
 * group is OPTIONAL: a pack without it keeps today's live row (no checks), and
 * Verificar answers with the pack's other words.
 */
export interface TenantDomainActiveCopy {
  /** The TXT check's title. */
  readonly txtFound: string;
  /**
   * OPTIONAL (FUT-9556): the TXT check's title once a re-verify did not find the
   * record, until a later one does. Without it the check keeps `txtFound`.
   */
  readonly txtNotFound?: string;
  /** When the TXT record was last seen, from the ISO time of the last successful verify. */
  txtSeen(verifiedAt: string): string;
  /** Keep the record at the provider. */
  readonly txtKeep: string;
  /** The button that shows the TXT record, and the one that hides it again. */
  readonly showTxt: string;
  readonly hideTxt: string;
  /** Both names of a pair point here. */
  readonly pointingPair: string;
  /** The one subdomain points here. */
  readonly pointingOne: string;
  /** The names that point here, as one line under the check ("a e b"). */
  pointingNames(hostnames: readonly string[]): string;
  /** The names that do NOT point here (one or both). */
  pointingNot(hostnames: readonly string[]): string;
  /** No answer yet for where the name (or a pair's names) points: never told as a problem. */
  pointingUnknown(pair: boolean): string;
  /** The platform address check's title. */
  readonly platformWorks: string;
  /** The verify button while its write is in flight. */
  readonly verifying: string;
  /** A re-verify found the TXT record. */
  readonly verifyFound: string;
  /**
   * OPTIONAL (FUT-9556): a re-verify settled, refused nothing, and did not find
   * the TXT record. Without it the row gives that verify no answer.
   */
  readonly verifyNotFound?: string;
  /**
   * A re-verify refused for asking too often. Told on a row that is up only, so
   * it may say the domain stays live; a domain taken down gets `takenDownVerifyRate`.
   */
  readonly verifyRate: string;
  /** In the verify button's place when the plan does not include it. */
  readonly planLocked: string;
  /** The line under it, told on a row that is up only, as `verifyRate`; a domain taken down gets `takenDownPlanNote`. */
  readonly planNote: string;
  /*
   * The TXT record gone from the provider (FUT-9526), all OPTIONAL: a pack
   * without every one of them (the two `takenDown…` refusals at the end aside)
   * keeps today's live row. Dates are ISO times;
   * `hostnames` are the domain's names (one, or a pair's two).
   */
  /** The TXT check's title while the record is missing. */
  readonly txtMissingTitle?: string;
  /** The moment the domain goes down, written out (the prototype: weekday, day, month and time). */
  txtMissingDate?(until: string): string;
  /**
   * Until when the domain stays up (`txtMissingDate`'s words), how many days
   * are left, and which names go down with it. The row sets the date and each
   * name in bold wherever the sentence has them.
   */
  txtMissingBody?(untilWords: string, daysLeft: number, hostnames: readonly string[]): string;
  /** What to do, above the record: publish it again and verify. */
  readonly txtMissingHow?: string;
  /** The status chip while the record is missing: when the domain goes down. */
  txtMissingChip?(until: string): string;
  /** Under the 7-day bar: how many days the record has been missing (1 to 7). */
  txtMissingDays?(days: number): string;
  /** Under the 7-day bar on the day the count started. */
  readonly txtMissingStarted?: string;
  /** Past the date and still up: the domain goes down at the next check. */
  readonly txtMissingDue?: string;
  /** The status chip of a domain taken down. */
  readonly takenDownChip?: string;
  /** The TXT check's title once the domain was taken down, from when. */
  takenDownTitle?(takenDownAt: string): string;
  /**
   * Why it went down, which names did, and where the tenant still answers (null:
   * the host gave no address). The row sets each name and the address in bold.
   */
  takenDownBody?(hostnames: readonly string[], platformAddress: string | null): string;
  /** How to bring it back, above the record, for these names (the prototype: the pair comes back together). */
  takenDownHow?(hostnames: readonly string[]): string;
  /** A verify that did not find the record on a domain whose count had not started: it starts now. */
  readonly verifyFirstMiss?: string;
  /** A verify that still did not find it: the date stays the same. */
  verifyStillMissing?(until: string): string;
  /** A verify of a domain taken down that still did not find it: where the tenant still answers. */
  verifyStillDown?(platformAddress: string | null): string;
  /** A verify that could not ask the provider: try again later. */
  readonly verifyUnknown?: string;
  /**
   * OPTIONAL on their own (FUT-9769): a verify of a domain TAKEN DOWN refused
   * for asking too often, and one the plan does not include. The domain is off
   * the air, so never say here that it stays live. Without them that row shows
   * the refusal's own `message`, as the host's route wrote it, and never
   * `verifyRate` or `planNote`: that message must be true of a domain that is
   * down too.
   */
  readonly takenDownVerifyRate?: string;
  readonly takenDownPlanNote?: string;
}

/** The keys a live row needs to draw the missing-TXT and taken-down states: all of them, or none. */
export const TENANT_DOMAINS_TXT_COPY_KEYS = [
  'txtMissingTitle',
  'txtMissingDate',
  'txtMissingBody',
  'txtMissingHow',
  'txtMissingChip',
  'txtMissingDays',
  'txtMissingStarted',
  'txtMissingDue',
  'takenDownChip',
  'takenDownTitle',
  'takenDownBody',
  'takenDownHow',
  'verifyFirstMiss',
  'verifyStillMissing',
  'verifyStillDown',
  'verifyUnknown',
] as const;

/** The live row's TXT words, every one given. */
export type TenantDomainTxtCopy = Required<Pick<TenantDomainActiveCopy, (typeof TENANT_DOMAINS_TXT_COPY_KEYS)[number]>>;

/** The pack's TXT words when it has every one of them; otherwise null, and the row draws today's states. */
export function txtCopyOf(active: TenantDomainActiveCopy | undefined): TenantDomainTxtCopy | null {
  if (active === undefined) return null;
  return TENANT_DOMAINS_TXT_COPY_KEYS.every((key) => active[key] !== undefined) ? (active as TenantDomainTxtCopy) : null;
}

/** One language's pack for the screen. */
export interface TenantDomainsCopy {
  records: TenantDomainRecordsCopy;
  pair: TenantDomainPairCopy;
  /** OPTIONAL (FUT-6499): without it an ACTIVE row shows no checks. */
  active?: TenantDomainActiveCopy;
  /** The accessible name of an alert's close button. */
  closeAlert: string;
}

type Kind = 'text' | 'sentence';

export const TENANT_DOMAINS_COPY_SHAPE = {
  records: {
    awaitingVerification: 'text',
    verificationFailed: 'text',
    verified: 'text',
    active: 'text',
    disabled: 'text',
    dnsNotHereYet: 'sentence',
    removeTitle: 'text',
    placeholder: 'text',
    emptyTitle: 'text',
    emptyBody: 'text',
    recordType: 'text',
    recordName: 'text',
    recordValue: 'text',
    txtStep: 'text',
    kindApex: 'text',
    kindSubdomain: 'text',
    yourCase: 'text',
    apexGuide: 'sentence',
    subdomainGuide: 'sentence',
    otherApexGuide: 'sentence',
    otherSubdomainGuide: 'sentence',
    fullNameFallback: 'sentence',
    pointWithRecord: 'sentence',
    pointWithRecords: 'text',
    recordLabel: 'sentence',
    notPointedWarning: 'text',
    copyValue: 'text',
    copiedValue: 'text',
    copyValueLabel: 'sentence',
    verifyAction: 'text',
    removeAction: 'text',
  },
  pair: {
    pairAnnouncement: 'sentence',
    pairName: 'sentence',
    principalQuestion: 'text',
    principalRootPhone: 'text',
    principalWwwPhone: 'text',
    principalChangeActive: 'text',
    edgePrincipalPending: 'sentence',
    txtStepPair: 'text',
    txtStepPairPhone: 'text',
    pointBothNames: 'text',
    replaceOldRecords: 'text',
    replaceOldRecordsPhone: 'text',
    answersAt: 'sentence',
    redirectsFrom: 'sentence',
    otherNamePhone: 'sentence',
    removedTitle: 'sentence',
    removedLine: 'sentence',
    restore: 'text',
    locale: 'text',
    removeFromList: 'text',
    removeConsequence: 'text',
  },
  active: {
    txtFound: 'text',
    txtNotFound: 'text',
    txtSeen: 'sentence',
    txtKeep: 'text',
    showTxt: 'text',
    hideTxt: 'text',
    pointingPair: 'text',
    pointingOne: 'text',
    pointingNames: 'sentence',
    pointingNot: 'sentence',
    pointingUnknown: 'sentence',
    platformWorks: 'text',
    verifying: 'text',
    verifyFound: 'text',
    verifyNotFound: 'text',
    verifyRate: 'text',
    planLocked: 'text',
    planNote: 'text',
    txtMissingTitle: 'text',
    txtMissingDate: 'sentence',
    txtMissingBody: 'sentence',
    txtMissingHow: 'text',
    txtMissingChip: 'sentence',
    txtMissingDays: 'sentence',
    txtMissingStarted: 'text',
    txtMissingDue: 'text',
    takenDownChip: 'text',
    takenDownTitle: 'sentence',
    takenDownBody: 'sentence',
    takenDownHow: 'sentence',
    verifyFirstMiss: 'text',
    verifyStillMissing: 'sentence',
    verifyStillDown: 'sentence',
    verifyUnknown: 'text',
    takenDownVerifyRate: 'text',
    takenDownPlanNote: 'text',
  },
  closeAlert: 'text',
} as const satisfies {
  records: { [K in keyof TenantDomainRecordsCopy]-?: Kind };
  pair: { [K in keyof TenantDomainPairCopy]-?: Kind };
  active: { [K in keyof TenantDomainActiveCopy]-?: Kind };
  closeAlert: Kind;
};

/** The groups a pack may leave out whole; given, every key of it is checked. */
export const TENANT_DOMAINS_OPTIONAL_COPY_GROUPS: ReadonlySet<'active'> = new Set(['active']);

/** The keys a pack may leave out (added after the first release): the screen omits what they would say. */
export const TENANT_DOMAINS_OPTIONAL_COPY_KEYS: ReadonlySet<string> = new Set([
  'pair.edgePrincipalPending',
  ...TENANT_DOMAINS_TXT_COPY_KEYS.map((key) => `active.${key}`),
  'active.txtNotFound',
  'active.verifyNotFound',
  'active.takenDownVerifyRate',
  'active.takenDownPlanNote',
]);
