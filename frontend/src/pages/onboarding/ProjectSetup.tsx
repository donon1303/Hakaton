import { useState } from 'react';
import { Icon } from '../../components/Icon';
import {
  detailsForReview, requiredProjectDetails, setupFor,
  type LocalProfile, type ProjectDetails, type ProjectDraft, type ProjectSetupState, type SetupStep, type StepState
} from '../../data/onboarding';
import { defaultTeamSettings } from '../../data/teamModel';
import { AISetup, RolesSetup, StartSetup, TeamSetup } from './SetupSteps';
import { OnboardingShell } from './OnboardingScreens';
import { ProjectIntake } from './ProjectIntake';

const steps = ['Проект', 'Команда', 'Роли', 'Настройки ИИ', 'Начало работы'];
export function ProjectSetup({ draft, profiles, onSave, onEditProfile, onExit, onStart, error }: {
  draft: ProjectDraft; profiles: LocalProfile[]; onSave: (draft: ProjectDraft) => boolean;
  onEditProfile: () => void; onExit: () => void; onStart: () => void; error: string;
}) {
  const [feedback, setFeedback] = useState('');
  const setup = setupFor(draft);
  const step = setup.step;
  const mode = draft.intakeMode ?? 'manual';
  const pending = Object.keys(draft.suggestions).length > 0;

  function changeDetail<K extends keyof ProjectDetails>(key: K, value: ProjectDetails[K]) {
    const suggestions = { ...draft.suggestions };
    delete suggestions[key];
    onSave({ ...draft, details: { ...draft.details, [key]: value }, suggestions, stepComplete: false,
      setup: key === 'stage' && value !== draft.details.stage ? { ...setup, planText: undefined } : setup });
    setFeedback('');
  }

  function changeSetup(next: ProjectSetupState) {
    onSave({ ...draft, setup: next });
  }

  function goTo(next: SetupStep) {
    if (next > setup.reached || (next > 1 && !draft.stepComplete)) return;
    changeSetup({ ...setup, step: next });
    setFeedback('');
  }

  function next(result: StepState = 'done', configuration = setup) {
    if (step === 5) {
      onStart();
      return;
    }
    const details = step === 1 ? detailsForReview(draft) : draft.details;
    if (step === 1) {
      const missing = requiredProjectDetails.find(key => !details[key].trim());
      if (mode === 'assistant' && (pending || missing)) {
        if (onSave({ ...draft, intakeMode: 'manual' })) {
          setFeedback(pending ? 'Проверь предложенные значения и нажми «Далее», чтобы подтвердить их.'
            : 'Заполни название, цель и текущий этап проекта.');
        }
        return;
      }
      if (missing) {
        setFeedback('Укажи ' + (missing === 'name' ? 'название проекта' : missing === 'goal' ? 'цель проекта' : 'текущий этап') + ' или подтверди предложенное значение.');
        document.getElementById('setup-field-' + missing)?.focus();
        return;
      }
    }
    const target = (step + 1) as SetupStep;
    if (onSave({ ...draft, details, suggestions: step === 1 ? {} : draft.suggestions,
      stepComplete: step === 1 || draft.stepComplete, setup: {
      ...configuration, planText: details.stage !== draft.details.stage ? undefined : configuration.planText,
      step: target, reached: Math.max(target, setup.reached) as SetupStep,
      results: { ...configuration.results, [step]: result }
    } })) setFeedback('');
  }

  return <OnboardingShell label="Создание проекта" action={
    <button type="button" className="onboarding-text-link" onClick={onExit}>Сохранить и выйти <Icon name="external" /></button>
  }>
    <main className="onboarding-content onboarding-setup">
      <h1>Создание проекта</h1>
      <ol className="onboarding-steps" aria-label="Этапы настройки">{steps.map((label, index) => {
        const number = (index + 1) as SetupStep;
        const status = number === 1 && !draft.stepComplete ? undefined : setup.results[number];
        return <li key={label} aria-current={number === step ? 'step' : undefined}>
          <button type="button" disabled={number === step || number > setup.reached || (number > 1 && !draft.stepComplete)}
            onClick={() => goTo(number)}>
            <span>{status === 'done' && number !== step ? <Icon name="check" /> : number}</span>{label}
            {status === 'skipped' && <span className="sr-only"> · пропущен</span>}
          </button>
        </li>;
      })}</ol>
      {step === 1 && <ProjectIntake draft={draft} mode={mode} onSave={onSave} onDetailChange={changeDetail}
        onModeChange={intakeMode => {
          if (onSave({ ...draft, intakeMode })) setFeedback('');
        }} />}
      {step === 2 && <TeamSetup draft={draft} setup={setup} profiles={profiles} onSolo={() => next('skipped')} />}
      {step === 3 && <RolesSetup setup={setup} profiles={profiles} ownerId={draft.ownerId} onEditProfile={onEditProfile} onChange={changeSetup} />}
      {step === 4 && <AISetup setup={setup} onChange={changeSetup} />}
      {step === 5 && <StartSetup draft={draft} setup={setup} profiles={profiles} onEdit={goTo} onChange={changeSetup} />}
      {(error || feedback) && <p role="alert" className="onboarding-setup-feedback onboarding-error">{error || feedback}</p>}
      <footer className="onboarding-setup-footer">
        <button type="button" className="onboarding-text-link onboarding-back"
          onClick={() => step === 1 ? onExit() : goTo((step - 1) as SetupStep)}><Icon name="arrow" />Назад</button>
        {step === 3 && <button type="button" className="onboarding-text-link" onClick={() => next('skipped')}>Пропустить этот шаг</button>}
        {step === 4 && <button type="button" className="onboarding-text-link"
          onClick={() => changeSetup({ ...setup, settings: defaultTeamSettings, mentorMode: 'mentor' })}>
          Использовать значения по умолчанию
        </button>}
        <button type="button" className="task-button task-primary" onClick={() => next()}>
          {step === 5 ? 'Начать работу' : 'Далее'} <Icon name="arrow" />
        </button>
      </footer>
    </main>
  </OnboardingShell>;
}
