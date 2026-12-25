import { SectionOnboarding } from '@12-apps/ui/data-display/SectionOnboarding';
import { StepCardList, type StepCardItem } from '@12-apps/ui/data-display/StepCardList';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import { WorkflowStep } from '@12-apps/ui/utility/WorkflowStep';
import * as React from 'react';

import { Section } from './Section';

const STEPS = [
  { id: 'connect', label: 'Conectar conta' },
  { id: 'homolog', label: 'Homologar' },
  { id: 'activate', label: 'Ativar vendas' },
];
const LABELS = { startLabel: 'Começar', editLabel: 'Editar', collapseLabel: 'Fechar' };

/** The native `SectionOnboarding` in its three states, each section's form a line of text. */
export function SectionOnboardingSection({ onCount }: { onCount: () => void }): React.JSX.Element {
  return (
    <Section title="SectionOnboarding" testID="section-section-onboarding">
      <SectionOnboarding {...LABELS} status="unconfigured" title="Receba pagamentos" description="Conecte o provedor de pagamento." steps={STEPS} testID="onboarding-hero">
        <Text testID="onboarding-hero-form">Formulário do provedor</Text>
      </SectionOnboarding>
      <SectionOnboarding {...LABELS} status="in-progress" title="Homologação" steps={STEPS} activeStepId="homolog" completedStepIds={['connect']} testID="onboarding-progress">
        <Text>Envie os documentos.</Text>
      </SectionOnboarding>
      <SectionOnboarding
        {...LABELS}
        status="configured"
        title="Conta de pagamento"
        configuredTitle="Conta de pagamento conectada"
        configuredSummary="Recebendo desde 12/12"
        testID="onboarding-configured"
      >
        <Button variant="outline" size="sm" onPress={onCount} testID="onboarding-configured-save">
          Salvar
        </Button>
      </SectionOnboarding>
    </Section>
  );
}

function orderSteps(step: number, back: (to: number) => void): StepCardItem[] {
  const titles = ['Tamanho', 'Sabor', 'Bebida'];
  const answers = ['Grande', 'Calabresa', 'Suco'];
  return titles.map((title, index) => ({
    id: `step-${index + 1}`,
    title,
    state: index < step ? 'done' : index === step ? 'current' : 'todo',
    answer: answers[index],
    changeLabel: 'Alterar',
    changeAriaLabel: `Alterar ${title.toLowerCase()}`,
    onChange: () => back(index),
  }));
}

/** The native `StepCardList`: "Continuar" moves the current step on, "Alterar" brings one back. */
export function StepCardListSection(): React.JSX.Element {
  const [step, setStep] = React.useState(0);
  const items = orderSteps(step, setStep).map((item, index) =>
    index === step
      ? {
          ...item,
          children: (
            <Button size="sm" onPress={() => setStep((current) => current + 1)} testID="steps-continue">
              Continuar
            </Button>
          ),
        }
      : item,
  );
  return (
    <Section title="StepCardList" testID="section-step-card-list">
      <StepCardList items={items} aria-label="Montar pedido" testID="steps" />
      <StepCardList
        items={[{ id: 'cep', title: 'CEP', state: 'error', answer: '00000-000', error: 'CEP fora da área de entrega', changeLabel: 'Corrigir', changeAriaLabel: 'Corrigir CEP', onChange: () => setStep(0) }]}
        aria-label="Entrega"
        testID="steps-error"
      />
    </Section>
  );
}

const FLOW = [
  { title: 'Abrir comanda', status: 'pending' as const },
  { title: 'Pedido', description: 'Itens da mesa', status: 'pending' as const },
  { title: 'Pagamento', status: 'pending' as const, disabled: true },
  { title: 'Fechar', status: 'pending' as const },
];

/** The native `WorkflowStep`: a press, Enter or Space on a step makes it the current one; a disabled step takes none. */
export function WorkflowStepSection(): React.JSX.Element {
  const [current, setCurrent] = React.useState(1);
  return (
    <Section title="WorkflowStep" testID="section-workflow-step">
      <WorkflowStep steps={FLOW} currentStep={current} interactive onStepClick={(index) => setCurrent(index)} testID="workflow" />
      <WorkflowStep steps={FLOW} currentStep={2} orientation="vertical" variant="outlined" color="success" testID="workflow-vertical" />
    </Section>
  );
}

/** The step pieces, one group so the gallery keeps one line for them. */
export function StepSections(): React.JSX.Element {
  return (
    <>
      <StepCardListSection />
      <WorkflowStepSection />
    </>
  );
}
