import { createEmailPreviewScreen, EN_US_EMAIL_PREVIEW_COPY } from '@12-apps/notifications/email/previews/react';
import * as React from 'react';

import { Section } from './Section';

const { page: EmailPreviewsPage } = createEmailPreviewScreen({
  apiBase: '/api/platform/email-previews',
  copy: EN_US_EMAIL_PREVIEW_COPY,
});

/**
 * The mail preview page of `@12-apps/notifications/email/previews/react`,
 * mounted as a host mounts it. This app has no API: `email-previews.spec.ts`
 * answers the page's two reads.
 */
export function EmailPreviewsSection(): React.JSX.Element {
  return (
    <Section title="Email previews" testID="section-email-previews">
      <EmailPreviewsPage />
    </Section>
  );
}
