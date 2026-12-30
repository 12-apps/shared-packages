'use client';

import { useMemo, type JSX } from 'react';

import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { RefusalAlert, useFocusAfterRefusal } from '../refusal-alert';
import { AccessBlockView } from './access-block';
import { inviteSentence, type RowWords } from './people-rows';
import { placeOptions } from './people-tab';
import { offeredPlaces } from './tree';
import type { NetworkTeamCopy } from './copy';
import type { NetworkInvite } from './types';
import { useAccessDraft, type AccessDraft, type AccessDraftOptions, type AccessFailure } from './use-access-draft';

/**
 * The side panel of "Editar" and "Convidar pessoa" (contract T-Q3 to R-Q6,
 * C-Q9, C-Q10): who, the scope line, one block per access, and the act. A
 * refusal or a lost answer keeps it open with the sentence on top.
 */

type AccessPanelProps = Omit<AccessDraftOptions, 'copy' | 'tree'> & { words: RowWords };

/**
 * The alert's title says what happened (E19-11): "Não foi salvo" only over a
 * refusal; a lost answer may have been saved; a known invite needs none.
 */
function failureTitle(copy: NetworkTeamCopy, kind: AccessFailure['kind'] | undefined): string | undefined {
  if (kind === 'lost') return copy.panel.lostTitle;
  if (kind === 'refused') return copy.panel.refusedTitle;
  return undefined;
}

function panelTitle(props: AccessPanelProps): string {
  const { target, words } = props;
  if (target.kind === 'person') return target.person.name;
  if (target.kind === 'invite') return target.invite.email;
  return words.copy.panel.inviteTitle;
}

/** The invite's sentence and its two acts. Each takes the focus back when it does not land. */
function InviteActs({ copy, invite, draft }: { copy: NetworkTeamCopy; invite: NetworkInvite; draft: AccessDraft }): JSX.Element {
  const failed = draft.failure !== null;
  const resend = useFocusAfterRefusal(draft.busy, failed);
  const cancel = useFocusAfterRefusal(draft.busy, failed);
  return (
    <Stack gap={1}>
      <Text color={invite.expired ? 'danger' : 'secondary'} dataTestId="network-team-panel-sentence">
        {inviteSentence(copy, invite)}
      </Text>
      <Box direction="row" wrap gap={1}>
        <Button
          ref={resend.button}
          variant="outline"
          size="sm"
          disabled={draft.busy}
          onClick={() => {
            resend.sent();
            draft.resend();
          }}
          dataTestId="network-team-panel-resend"
        >
          {copy.panel.resend}
        </Button>
        <Button
          ref={cancel.button}
          variant="outline"
          size="sm"
          color="danger"
          disabled={draft.busy}
          onClick={() => {
            cancel.sent();
            draft.cancelInvite();
          }}
          dataTestId="network-team-panel-cancel-invite"
        >
          {copy.panel.cancelInvite}
        </Button>
      </Box>
    </Stack>
  );
}

/** Under the title: the e-mail, the invite's sentence and its two acts, or the e-mail field. */
function Who(props: AccessPanelProps & { draft: AccessDraft }): JSX.Element {
  const { target, words, draft } = props;
  const { copy } = words;
  if (target.kind === 'person') {
    return (
      <Text color="secondary" dataTestId="network-team-panel-email">
        {target.person.email}
      </Text>
    );
  }
  if (target.kind === 'invite') {
    return <InviteActs copy={copy} invite={target.invite} draft={draft} />;
  }
  return (
    <Input
      inputRef={draft.emailRef}
      type="email"
      label={copy.panel.email}
      placeholder={copy.panel.emailPlaceholder}
      value={draft.email}
      onChange={(event) => draft.setEmail(event.target.value)}
      fullWidth
      dataTestId="network-team-panel-email-field"
    />
  );
}

export function AccessPanel(props: AccessPanelProps): JSX.Element {
  const { words, target } = props;
  const { copy } = words;
  const draft = useAccessDraft({ ...props, copy, tree: words.tree });
  const save = useFocusAfterRefusal(draft.busy, draft.failure !== null);
  // One object per sentence shown: the alert scrolls itself into view on each new one.
  const refusal = useMemo(() => (draft.failure === null ? null : { error: draft.failure.message }), [draft.failure]);
  const offered = useMemo(() => offeredPlaces(words.tree, props.snapshot.viewer), [words.tree, props.snapshot.viewer]);
  const options = useMemo(() => placeOptions(words, offered), [words, offered]);
  return (
    <Dialog
      open
      variant="side-panel"
      size="xs"
      title={panelTitle(props)}
      closeLabel={copy.panel.close}
      onClose={props.onClose}
      dataTestId="network-team-panel"
    >
      <DialogContent>
        <Stack gap={2}>
          <Who {...props} draft={draft} />
          {refusal !== null && (
            <RefusalAlert
              title={failureTitle(copy, draft.failure?.kind)}
              refusal={refusal}
              testId="network-team-panel-failure"
            />
          )}
          <Text variant="caption" fade={false} color="secondary">
            {copy.panel.scope}
          </Text>
          {draft.blocks.map((block, index) => (
            <AccessBlockView
              key={block.key}
              index={index}
              words={words}
              block={block}
              placeOptions={options}
              grantable={props.snapshot.viewer.grantableRoles}
              locked={draft.locked[index] ?? false}
              canRemove={draft.blocks.length > 1}
              onMove={(placeId) => draft.move(index, placeId)}
              onToggle={(role, checked) => draft.toggle(index, role, checked)}
              onRemove={() => draft.remove(index)}
            />
          ))}
          {/* Where the viewer may give nothing, a new access has no place to start (R-Q5). */}
          {offered.length > 0 && (
            <Stack align="start">
              <Button variant="text" size="sm" onClick={draft.add} dataTestId="network-team-panel-add">
                {copy.panel.addAccess}
              </Button>
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button
          ref={save.button}
          variant="solid"
          fullWidth
          loading={draft.busy}
          disabled={!draft.complete || draft.busy}
          onClick={() => {
            save.sent();
            draft.save();
          }}
          dataTestId="network-team-panel-save"
        >
          {target.kind === 'new' ? copy.panel.send : copy.panel.save}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
