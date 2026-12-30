/**
 * The management screen, one page for the web and React Native: pick a flag,
 * see its testers, add one by email, toggle or revoke. Drawn only from
 * `@12-apps/ui` pieces that have a native build. Each person is one block, not
 * a table row, since a phone has no room for four columns.
 *
 * It draws no scroll container: the host's screen frame owns scrolling.
 */

import { Alert } from "@12-apps/ui/data-display/Alert";
import { Button } from "@12-apps/ui/form/Button";
import { FormField } from "@12-apps/ui/form/Form";
import { Input } from "@12-apps/ui/form/Input";
import { Box } from "@12-apps/ui/layout/Box";
import { List } from "@12-apps/ui/layout/List";
import { Panel } from "@12-apps/ui/layout/Panel";
import { RowButton } from "@12-apps/ui/layout/RowButton";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Heading } from "@12-apps/ui/typography/Heading";
import { Text } from "@12-apps/ui/typography/Text";
import { useId, useState, type JSX } from "react";

import type { FlagSummary, GrantView, OrphanGrantSummary } from "../index";
import type { FeatureFlagsApiClient, GrantsPage } from "./api";
import { formatCopy, type FeatureFlagsCopy } from "./copy";
import { grantActions, pageCount, useFlagsState, type FlagsState } from "./page-state";

interface PageProps {
  api: FeatureFlagsApiClient;
  copy: FeatureFlagsCopy;
}

/**
 * The HTML standard's own test for `<input type="email">`: the panel's form
 * turns the browser's check off, and a native field validates nothing.
 */
const EMAIL =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function FlagRow(props: {
  copy: FeatureFlagsCopy;
  flag: FlagSummary;
  selected: boolean;
  onSelect: (key: string) => void;
}): JSX.Element {
  const { flag, selected } = props;
  const tally = formatCopy(props.copy.tally, { enabled: flag.enabledCount, total: flag.grantCount });
  const spoken = [flag.label, flag.key, tally, flag.description].filter((part) => part !== null);
  return (
    <RowButton
      aria-label={spoken.join(", ")}
      pressed={selected}
      onClick={() => props.onSelect(flag.key)}
      direction="column"
      align="stretch"
      gap={0.5}
      p={1.5}
      radius="md"
      bordered
      borderColor={selected ? "primary" : undefined}
      borderWidth={selected ? 2 : 1}
      testID={`ff-flag-${flag.key}`}
    >
      <Text weight="semibold" wrapAnywhere>
        {flag.label}
      </Text>
      <Box alignSelf="start" maxWidth="100%">
        <Text variant="code" size="sm" wrapAnywhere>
          {flag.key}
        </Text>
      </Box>
      <Text size="sm" color="secondary">
        {tally}
      </Text>
      {flag.description === null ? null : (
        <Text size="sm" wrapAnywhere>
          {flag.description}
        </Text>
      )}
    </RowButton>
  );
}

function FlagList(props: {
  copy: FeatureFlagsCopy;
  flags: readonly FlagSummary[];
  selected: string | null;
  onSelect: (key: string) => void;
}): JSX.Element {
  if (props.flags.length === 0) {
    return <Text testID="ff-flags-empty">{props.copy.flagsEmpty}</Text>;
  }
  return (
    <List gap={1} testID="ff-flag-list">
      {props.flags.map((flag) => (
        <List.Item key={flag.key}>
          {/* The machine-readable tally beside the copy: the packaged journeys
              assert these on the web, so a host that overrides every string
              still runs them unchanged. */}
          <Box
            testID={`ff-flag-tally-${flag.key}`}
            data-grant-count={flag.grantCount}
            data-enabled-count={flag.enabledCount}
          >
            <FlagRow
              copy={props.copy}
              flag={flag}
              selected={flag.key === props.selected}
              onSelect={props.onSelect}
            />
          </Box>
        </List.Item>
      ))}
    </List>
  );
}

function Orphans(props: {
  copy: FeatureFlagsCopy;
  orphans: readonly OrphanGrantSummary[];
}): JSX.Element | null {
  if (props.orphans.length === 0) return null;
  return (
    <Stack component="section" gap={1} testID="ff-orphans">
      <Heading level="h3">{props.copy.orphansTitle}</Heading>
      <Text>{props.copy.orphansHint}</Text>
      <List gap={0.5}>
        {props.orphans.map((orphan) => (
          <List.Item key={orphan.flagKey}>
            <Text family="mono" wrapAnywhere>
              {`${orphan.flagKey} — ${orphan.grantCount}`}
            </Text>
          </List.Item>
        ))}
      </List>
    </Stack>
  );
}

function GrantRow(props: {
  copy: FeatureFlagsCopy;
  grant: GrantView;
  busy: boolean;
  onToggle: (grant: GrantView) => void;
  onRevoke: (grant: GrantView) => void;
}): JSX.Element {
  const { copy, grant } = props;
  const person = grant.email ?? grant.userId;
  const toggle = grant.enabled ? copy.disable : copy.enable;
  return (
    <Stack
      gap={0.5}
      p={1.5}
      radius="md"
      bordered
      testID={`ff-grant-${grant.userId}`}
      // Machine-readable beside the copy, for the packaged journeys on the web.
      data-enabled={grant.enabled ? "true" : "false"}
    >
      <Text weight="semibold" wrapAnywhere>
        {person}
      </Text>
      {grant.name === null ? null : (
        <Text size="sm" wrapAnywhere>
          {grant.name}
        </Text>
      )}
      <Text size="sm" color="secondary" wrapAnywhere>
        {`${copy.grantedByPrefix} ${grant.grantedBy}`}
      </Text>
      {grant.note === null || grant.note === "" ? null : (
        <Text size="sm" wrapAnywhere>
          {`${copy.thNote}: ${grant.note}`}
        </Text>
      )}
      <Text size="sm">{`${copy.thStatus}: ${grant.enabled ? copy.statusOn : copy.statusOff}`}</Text>
      <Stack
        role="group"
        aria-label={`${copy.thActions}: ${person}`}
        direction="row"
        gap={1}
        wrap
        pt={0.5}
      >
        <Button
          variant="outline"
          aria-label={`${toggle}: ${person}`}
          disabled={props.busy}
          onClick={() => props.onToggle(grant)}
          testID={`ff-toggle-${grant.userId}`}
        >
          {toggle}
        </Button>
        <Button
          variant="outline"
          color="danger"
          aria-label={`${copy.revoke}: ${person}`}
          disabled={props.busy}
          onClick={() => props.onRevoke(grant)}
          testID={`ff-revoke-${grant.userId}`}
        >
          {copy.revoke}
        </Button>
      </Stack>
    </Stack>
  );
}

/** One field with its label above it. The floating one `Input` draws is a single line, cut at 320 px with large text. */
function AddField(props: {
  type: "email" | "text";
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  testID: string;
}): JSX.Element {
  const id = useId();
  return (
    <FormField name={id} label={props.label} required={props.required}>
      {/* `aria-label` keeps the drawn asterisk out of the field's name. */}
      <Input
        id={id}
        type={props.type}
        aria-label={props.label}
        required={props.required}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        onSubmit={props.onSubmit}
        testID={props.testID}
      />
    </FormField>
  );
}

function AddGrantForm(props: {
  copy: FeatureFlagsCopy;
  busy: boolean;
  onAdd: (email: string, note: string) => Promise<boolean>;
}): JSX.Element {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  // A phone keyboard's suggestion leaves a trailing space, which a browser strips too.
  const address = email.trim();
  const blocked = props.busy || !EMAIL.test(address);
  const submit = (): void => {
    if (blocked) return;
    void props.onAdd(address, note).then((landed) => {
      if (!landed) return;
      // Only what was sent: the next address may be typed while this one is written.
      setEmail((current) => (current === email ? "" : current));
      setNote((current) => (current === note ? "" : current));
    });
  };
  return (
    <Panel
      title={<Heading level="h3">{props.copy.addSubmit}</Heading>}
      submit={{
        label: props.busy ? props.copy.adding : props.copy.addSubmit,
        disabled: blocked,
        dataTestId: "ff-add-submit",
      }}
      onSubmit={submit}
    >
      <Stack gap={1.5}>
        <AddField
          type="email"
          label={props.copy.addEmailLabel}
          required
          value={email}
          onChange={setEmail}
          onSubmit={submit}
          testID="ff-add-email"
        />
        <AddField
          type="text"
          label={props.copy.addNoteLabel}
          value={note}
          onChange={setNote}
          onSubmit={submit}
          testID="ff-add-note"
        />
      </Stack>
    </Panel>
  );
}

function GrantList(props: {
  copy: FeatureFlagsCopy;
  grants: GrantsPage;
  busy: boolean;
  onToggle: (grant: GrantView) => void;
  onRevoke: (grant: GrantView) => void;
}): JSX.Element {
  if (props.grants.items.length === 0) {
    return <Text testID="ff-grants-empty">{props.copy.grantsEmpty}</Text>;
  }
  return (
    <List gap={1} aria-label={props.copy.thUser}>
      {props.grants.items.map((grant) => (
        <List.Item key={grant.userId}>
          <GrantRow
            copy={props.copy}
            grant={grant}
            busy={props.busy}
            onToggle={props.onToggle}
            onRevoke={props.onRevoke}
          />
        </List.Item>
      ))}
    </List>
  );
}

function Paginator(props: { copy: FeatureFlagsCopy; state: FlagsState }): JSX.Element | null {
  const { copy, state } = props;
  if (state.grants === null) return null;
  const pages = pageCount(state.grants);
  const where = formatCopy(copy.pageOf, { page: state.page, pages, total: state.grants.total });
  return (
    <Stack role="navigation" aria-label={where} gap={1}>
      <Text testID="ff-page-of">{where}</Text>
      <Stack direction="row" gap={1}>
        <Button
          variant="outline"
          disabled={state.page <= 1 || state.busy}
          onClick={() => state.setPage((current) => Math.max(1, current - 1))}
          testID="ff-prev"
        >
          {copy.prev}
        </Button>
        <Button
          variant="outline"
          disabled={state.page >= pages || state.busy}
          onClick={() => state.setPage((current) => current + 1)}
          testID="ff-next"
        >
          {copy.next}
        </Button>
      </Stack>
    </Stack>
  );
}

function GrantsSection(props: {
  api: FeatureFlagsApiClient;
  copy: FeatureFlagsCopy;
  state: FlagsState;
  selected: string;
}): JSX.Element {
  const { copy, state } = props;
  const actions = grantActions(props.api, state, props.selected);
  return (
    <Stack component="section" gap={2} testID="ff-grants">
      <AddGrantForm copy={copy} busy={state.busy} onAdd={actions.add} />
      {state.grants === null ? null : (
        <GrantList
          copy={copy}
          grants={state.grants}
          busy={state.busy}
          onToggle={actions.toggle}
          onRevoke={actions.revoke}
        />
      )}
      <Paginator copy={copy} state={state} />
    </Stack>
  );
}

export function FeatureFlagsPage(props: PageProps): JSX.Element {
  const { api, copy } = props;
  const state = useFlagsState(api, copy);
  return (
    <Stack gap={2}>
      <Box component="header">
        <Heading level="h2">{copy.title}</Heading>
        <Text color="secondary">{copy.subtitle}</Text>
      </Box>
      {state.error === null ? null : (
        <Alert variant="danger" description={state.error} testID="ff-error" />
      )}
      {state.flags === null ? null : (
        <FlagList copy={copy} flags={state.flags} selected={state.selected} onSelect={state.select} />
      )}
      {state.selected === null ? (
        <Text testID="ff-select-prompt">{copy.selectPrompt}</Text>
      ) : (
        <GrantsSection api={api} copy={copy} state={state} selected={state.selected} />
      )}
      <Orphans copy={copy} orphans={state.orphans} />
    </Stack>
  );
}
