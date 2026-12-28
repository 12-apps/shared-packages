import { RichTextEditor } from '@12-apps/ui/form/RichTextEditor';
import { PT_BR_UI_LABELS } from '@12-apps/ui/pt-BR';
import * as React from 'react';

import { Section } from './Section';

const ALL_FORMATS = {
  bold: true,
  italic: true,
  underline: true,
  strikethrough: true,
  orderedList: true,
  unorderedList: true,
  link: true,
  image: true,
  codeBlock: true,
  quote: true,
};

/**
 * FUT-7866's RichTextEditor through the PUBLISHED native build. `react-native-webview`
 * has no browser build: its own "not supported" line stands in for the page, which
 * never says it is ready, so `rich-text-editor.spec.ts` reads the native frame and
 * toolbar around it, buttons off, and the android bundle check reads that the real
 * web view is in there.
 */
export function RichTextEditorSection(): React.JSX.Element {
  const [value, setValue] = React.useState('<p>Pão de queijo</p>');
  return (
    <Section title="RichTextEditor" testID="section-rich-text-editor">
      <RichTextEditor
        value={value}
        onChange={setValue}
        labels={PT_BR_UI_LABELS.richTextEditor}
        toolbar={ALL_FORMATS}
        maxLength={200}
        height={160}
        data-testid="harness-rte"
      />
      <RichTextEditor value="<p>Somente leitura</p>" labels={PT_BR_UI_LABELS.richTextEditor} readOnly data-testid="harness-rte-read-only" />
    </Section>
  );
}
