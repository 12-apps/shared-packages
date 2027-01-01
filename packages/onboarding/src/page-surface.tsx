import { TutorialOverlay, type TutorialOverlayProps } from '@12-apps/ui/feedback/TutorialOverlay';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { useState, type ReactNode } from 'react';

import { usePageActions, type PageSessionProps } from './page-session';

export interface PageTutorialProps extends PageSessionProps {
  copy: TutorialOverlayProps['copy'] & {
    resume: string;
    reset: string;
    confirm: string;
    cancel: string;
    retry: string;
    hint: string;
    gotIt: string;
    updateTitle: (title: string) => string;
  };
  /** Render the supplied controls in the account menu. Keep the owner mounted when it closes. */
  children: (controls: ReactNode) => ReactNode;
}

type Controls = ReturnType<typeof usePageActions>;

function Menu({ copy, session, close }: { copy: PageTutorialProps['copy']; session: Controls; close: () => void }) {
  const [confirm, ask] = useState(false);
  if (session.failed) return <Button onClick={session.retry}>{copy.retry}</Button>;
  if (!session.state || session.card) return null;
  if (confirm) return (
    <Stack>
      <Text>{copy.confirm}</Text>
      <Button onClick={() => { ask(false); session.control('reset'); }}>{copy.reset}</Button>
      <Button variant="ghost" onClick={() => ask(false)}>{copy.cancel}</Button>
    </Stack>
  );
  return (
    <Stack>
      {session.hint && <Text>{copy.hint}</Text>}
      {(session.state.status !== 'completed' || session.state.pausedNotice) && (
        <Button wrapLabel onClick={() => session.control('resume')}>{copy.resume}</Button>
      )}
      <Button wrapLabel variant="ghost" onClick={() => ask(true)}>{copy.reset}</Button>
      {session.hint && <Button variant="ghost" onClick={close}>{copy.gotIt}</Button>}
    </Stack>
  );
}

function PageOwner(props: PageTutorialProps) {
  const session = usePageActions(props);
  const { card, control } = session;
  const { copy } = props;
  const steps = card?.steps.map(saved => props.steps.find(step => step.id === saved.id) ?? saved) ?? [];
  const close = () => { session.setHint(false); props.onMenuChange(false); };
  const menu = <Menu session={session} copy={copy} close={close} />;
  return (
    <>
      {props.children(menu)}
      {card && (
        <TutorialOverlay
          key={card.index}
          steps={card.updates ? steps.map(s => ({ ...s, title: copy.updateTitle(s.title) })) : steps}
          copy={copy} initialStep={card.index} variant={steps[card.index]?.requiresAction ? 'tooltip' : 'spotlight'}
          onShown={session.shown} onTargetLost={session.lost} onNavigate={session.navigate}
          onSkip={() => control('pause')} onComplete={() => control('complete')}
          animated={false} allowSkip showProgress
        />
      )}
    </>
  );
}

export function PageTutorial(props: PageTutorialProps) {
  return <PageOwner key={JSON.stringify([props.scope, props.id, props.version])} {...props} />;
}
