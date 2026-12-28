import { CodeEditor } from '@12-apps/ui/form/CodeEditor';
import { PT_BR_CODE_EDITOR_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const RECEIPT = [
  '{',
  '  "pedido": 1042,',
  '  "itens": [{ "nome": "Pão de queijo com um nome bem comprido para quebrar a linha", "qtd": 3 }],',
  '  "total": 18.9',
  '}',
].join('\n');

/** The native code editor: typed into, wrapped, copied, and taken full screen. */
export function CodeEditorSection(): React.JSX.Element {
  const [code, setCode] = React.useState(RECEIPT);
  return (
    <Section title="CodeEditor" testID="section-code-editor">
      <CodeEditor
        copy={PT_BR_CODE_EDITOR_COPY}
        language="json"
        value={code}
        onChange={setCode}
        height={220}
        dataTestId="harness-code"
      />
      <Text testID="harness-code-lines">{`Linhas: ${code.split('\n').length}`}</Text>
      <CodeEditor
        copy={PT_BR_CODE_EDITOR_COPY}
        language="sql"
        theme="dark"
        value=""
        placeholder="SELECT * FROM pedidos"
        readOnly
        height={200}
        dataTestId="harness-code-empty"
      />
    </Section>
  );
}
