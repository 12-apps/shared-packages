import type { JSX } from 'react';

import { ToggleGroup } from '@12-apps/ui/form/ToggleGroup';
import { Box } from '@12-apps/ui/layout/Box';
import { HtmlFrame } from '@12-apps/ui/media/HtmlFrame';
import { Text } from '@12-apps/ui/typography/Text';

import type { EmailPreviewDetail } from '../catalog';

import type { EmailPreviewScreenCopy } from './copy';

/**
 * One rendered message, in the three ways it is worth looking at.
 *
 * - **HTML** — what most people will see, in a sandboxed frame at either of the
 *   two widths that matter. A phone is not a nice-to-have: more than half of
 *   transactional mail is opened on one, and the 600px card is exactly the
 *   thing that either survives that or does not.
 * - **Text** — the plain-text twin. Worth its own tab because it is what a spam
 *   filter scores, what a watch shows, and what a screen reader in plain-text
 *   mode reads — and because it is the half nobody ever looks at, which is how
 *   it drifts out of step with the HTML.
 * - **Source** — the markup itself, for the moment somebody is debugging why a
 *   client rendered it oddly.
 *
 * ## Why an iframe, and why sandboxed
 *
 * The mail is a whole document with its own `<body>` background, and rendering
 * that inside the console's DOM would both break the mail (the console's CSS
 * reaches it) and break the console (the mail's body styles reach the page). A
 * frame is the only honest preview.
 *
 * `HtmlFrame` is that frame on both platforms: `sandbox=""` on the web and a web
 * view that follows no link on a device — no scripts, no forms, no top-level navigation. These documents
 * come from the host's own renderer and carry no script, so this is less a
 * containment measure than a statement that the preview is INERT: a click on a
 * CTA inside a previewed mail must never navigate the operator anywhere, least
 * of all to a sample verification link.
 */

/** The two widths the HTML view renders at. */
export type PreviewWidth = 'desktop' | 'mobile';

/** Which of the three views is showing. */
export type PreviewTab = 'html' | 'text' | 'source';

/**
 * A phone. 390px is a common iPhone CSS width, and among the narrowest. In real
 * px, not design px: at a large text size those grow, and a mail tried at 585px
 * is no longer the one a phone shows.
 */
const MOBILE_WIDTH = 'px(390)';

/** Text exactly as it was written: its own lines kept, long ones wrapped, in a pane that scrolls by itself. */
function Monospace({ children, testId }: { children: string; testId: string }): JSX.Element {
  return (
    <Box testID={testId} direction="column" p={2} radius={6} bordered bg="default" maxHeight={720} scroll>
      <Text family="mono" size={13} lineHeight={1.6} wrapAnywhere preserveLines>
        {children}
      </Text>
    </Box>
  );
}

function FramedMail({ html, width, title }: { html: string; width: PreviewWidth; title: string }): JSX.Element {
  return (
    <Box direction="row" justify="center" radius={6} bordered overflow="hidden">
      <HtmlFrame
        testID="email-preview-frame"
        title={title}
        html={html}
        width={width === 'mobile' ? MOBILE_WIDTH : '100%'}
        maxWidth="100%"
        height={760}
      />
    </Box>
  );
}

interface MessageViewProps {
  detail: EmailPreviewDetail;
  copy: EmailPreviewScreenCopy;
  tab: PreviewTab;
  width: PreviewWidth;
  onTabChange: (tab: PreviewTab) => void;
  onWidthChange: (width: PreviewWidth) => void;
}

export function MessageView(props: MessageViewProps): JSX.Element {
  const { detail, copy, tab, width, onTabChange, onWidthChange } = props;
  return (
    <Box testID="email-preview-view" direction="column" gap={1.5}>
      <Box direction="column">
        <Text size="xs" color="secondary">
          {copy.subjectLabel}
        </Text>
        <Text size="md" weight="medium" testID="email-preview-subject">
          {detail.subject}
        </Text>
      </Box>
      <Box direction="row" wrap gap={1} align="center">
        <ToggleGroup
          dataTestId="email-preview-tabs"
          variant="exclusive"
          value={tab}
          size="sm"
          options={[
            { value: 'html', label: copy.tabHtml },
            { value: 'text', label: copy.tabText },
            { value: 'source', label: copy.tabSource },
          ]}
          onChange={(_event, value) => {
            if (value) onTabChange(value as PreviewTab);
          }}
        />
        {tab === 'html' ? (
          <ToggleGroup
            dataTestId="email-preview-width"
            variant="exclusive"
            value={width}
            size="sm"
            options={[
              { value: 'desktop', label: copy.widthDesktop },
              { value: 'mobile', label: copy.widthMobile },
            ]}
            onChange={(_event, value) => {
              if (value) onWidthChange(value as PreviewWidth);
            }}
          />
        ) : null}
      </Box>
      {tab === 'html' ? <FramedMail html={detail.html} width={width} title={copy.frameTitle} /> : null}
      {tab === 'text' ? <Monospace testId="email-preview-text">{detail.text}</Monospace> : null}
      {tab === 'source' ? <Monospace testId="email-preview-source">{detail.html}</Monospace> : null}
    </Box>
  );
}
