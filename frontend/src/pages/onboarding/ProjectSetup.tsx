import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Icon } from '../../components/Icon';
import {
  allowedFileTypes, detailLimits, projectDetailLabels, projectStages, requiredProjectDetails, reviewDescription, setupFor,
  type DraftMaterial, type LocalProfile, type ProjectDetails, type ProjectDraft, type ProjectSetupState, type SetupStep, type StepState
} from '../../data/onboarding';
import { defaultTeamSettings } from '../../data/teamModel';
import { AISetup, RolesSetup, StartSetup, TeamSetup } from './SetupSteps';
import { OnboardingShell } from './OnboardingScreens';

const steps = ['Проект', 'Команда', 'Роли', 'Настройки ИИ', 'Начало работы'];
const fields = [
  ['name', 'folder', 'Пока не определено'], ['goal', 'target', 'Ожидает уточнения'],
  ['deadline', 'calendar', 'Не указаны'], ['stage', 'layers', 'Не определён'],
  ['constraints', 'warning', 'Ожидают уточнения']
] as const;

export function ProjectSetup({ draft, profiles, onSave, onExit, onStart, error }: {
  draft: ProjectDraft; profiles: LocalProfile[]; onSave: (draft: ProjectDraft) => boolean;
  onExit: () => void; onStart: () => void; error: string;
}) {
  const [feedback, setFeedback] = useState('');
  const setup = setupFor(draft);
  const step = setup.step;
  const nameInput = useRef<HTMLInputElement>(null);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const description = draft.input.trim();
    if (!description) return;
    const { suggestions, reply } = reviewDescription(draft, description);
    onSave({ ...draft, input: '', suggestions, messages: [...draft.messages, { id: crypto.randomUUID(), description, reply }] });
  }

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
    if (step === 1) {
      const missing = requiredProjectDetails.find(key => !draft.details[key].trim());
      if (missing) {
        setFeedback('Укажи ' + (missing === 'name' ? 'название проекта' : missing === 'goal' ? 'цель проекта' : 'текущий этап') + ' или подтверди предложенное значение.');
        document.getElementById('setup-field-' + missing)?.focus();
        return;
      }
    }
    const target = (step + 1) as SetupStep;
    if (onSave({ ...draft, stepComplete: step === 1 || draft.stepComplete, setup: {
      ...configuration, step: target, reached: Math.max(target, setup.reached) as SetupStep,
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
      {step === 1 && <div className="onboarding-setup-columns">
        <section className="onboarding-input-side onboarding-scroll" aria-labelledby="setup-chat-title" tabIndex={0}>
          <h2 id="setup-chat-title">Над чем будем работать?</h2>
          <p className="onboarding-intro">Расскажи о своей идее или прикрепи задание.<br />Я помогу определить цели, этапы и составить план.</p>
          {draft.messages.length > 0 && <div className="onboarding-chat-log" role="log" aria-label="История знакомства с проектом">
            {draft.messages.map(message => <article key={message.id}>
              <p className="onboarding-chat-user">{message.description}</p>
              <p className="onboarding-chat-answer"><Icon name="sparks" /><span>{message.reply}</span></p>
            </article>)}
          </div>}
          <form onSubmit={send} className="onboarding-compose">
            <label className="sr-only" htmlFor="project-description">Описание проекта</label>
            <textarea id="project-description" placeholder="Опиши свой проект…" rows={draft.messages.length ? 2 : 3} maxLength={5000} value={draft.input}
              onChange={event => onSave({ ...draft, input: event.target.value })} />
            <div className="onboarding-compose-actions">
              <label htmlFor="setup-attachments" className="onboarding-compose-paperclip" title="Прикрепить файл"><Icon name="paperclip" /><span className="sr-only">Прикрепить файл</span></label>
              <button type="submit" aria-label="Отправить описание" title="Отправить описание" disabled={!draft.input.trim()}><Icon name="arrow" /></button>
            </div>
          </form>
          <SetupMaterials materials={draft.materials} onChange={materials => onSave({ ...draft, materials })} />
        </section>
        <section className="onboarding-detail-side onboarding-scroll" aria-labelledby="setup-details-title" tabIndex={0}>
          <h2 id="setup-details-title">Что мы уже знаем</h2>
          {fields.map(([key, icon, placeholder]) => {
            const id = 'setup-field-' + key;
            const value = draft.details[key];
            const suggestion = draft.suggestions[key];
            return <div className="onboarding-detail" key={key}>
              <Icon name={icon} />
              <div>
                <label htmlFor={id}>{projectDetailLabels[key]}</label>
                {key === 'stage' ? <select id={id} value={value} onChange={event => {
                  const stage = projectStages.find(item => item === event.target.value);
                  changeDetail('stage', stage ?? '');
                }}>
                  <option value="">{placeholder}</option>
                  {projectStages.map(stage => <option key={stage}>{stage}</option>)}
                </select> : key === 'goal' || key === 'constraints'
                  ? <textarea id={id} rows={value.length > 44 ? 2 : 1} placeholder={placeholder} maxLength={detailLimits[key]} value={value}
                    onChange={event => changeDetail(key, event.target.value)} />
                  : <input id={id} ref={key === 'name' ? nameInput : undefined} placeholder={placeholder} maxLength={detailLimits[key]} value={value}
                    onChange={event => changeDetail(key, event.target.value)} />}
                {suggestion && <div className="onboarding-suggestion">
                  <span>Из твоего описания: <strong>{suggestion}</strong></span>
                  <button type="button" onClick={() => changeDetail(key, suggestion)} aria-label={'Подтвердить: ' + projectDetailLabels[key]}>
                    Подтвердить
                  </button>
                </div>}
              </div>
            </div>;
          })}
        </section>
      </div>}
      {step === 2 && <TeamSetup draft={draft} setup={setup} profiles={profiles} onChange={changeSetup} onSolo={() => next('skipped')} />}
      {step === 3 && <RolesSetup setup={setup} profiles={profiles} onChange={changeSetup} />}
      {step === 4 && <AISetup setup={setup} onChange={changeSetup} />}
      {step === 5 && <StartSetup draft={draft} setup={setup} profiles={profiles} onEdit={goTo} onChange={changeSetup} />}
      {(error || feedback) && <p role="alert" className="onboarding-setup-feedback onboarding-error">{error || feedback}</p>}
      <footer className="onboarding-setup-footer">
        <button type="button" className="onboarding-text-link onboarding-back"
          onClick={() => step === 1 ? onExit() : goTo((step - 1) as SetupStep)}><Icon name="arrow" />Назад</button>
        {step === 1 && <button type="button" className="onboarding-text-link" onClick={() => nameInput.current?.focus()}>Заполнить вручную</button>}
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

function displaySize(bytes: number) {
  const format = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
  return bytes < 1024 ? bytes + ' Б' : bytes < 1024 * 1024
    ? format.format(bytes / 1024) + ' КБ' : format.format(bytes / (1024 * 1024)) + ' МБ';
}
function SetupMaterials({ materials, onChange }: { materials: DraftMaterial[]; onChange: (materials: DraftMaterial[]) => void }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');

  function addFiles(list: FileList | null) {
    const files = Array.from(list ?? []);
    const added: DraftMaterial[] = [];
    let invalid = false;
    for (const file of files) {
      const format = file.name.split('.').at(-1)?.toLowerCase() ?? '';
      if (!allowedFileTypes.some(item => item === format)) {
        invalid = true;
        continue;
      }
      if ([...materials, ...added].some(item => item.kind === 'file' && item.name === file.name && item.size === file.size)) continue;
      added.push({ id: crypto.randomUUID(), kind: 'file', name: file.name, size: file.size, format: format.toUpperCase() });
    }
    if (added.length) onChange([...materials, ...added]);
    setError(invalid ? 'Можно прикрепить файлы PDF, DOCX, TXT и MD.' : '');
  }

  function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const url = new URL(link.trim());
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
      if (!materials.some(item => item.kind === 'link' && item.url === url.href)) {
        onChange([...materials, { id: crypto.randomUUID(), kind: 'link', url: url.href }]);
      }
      setLink('');
      setError('');
    } catch {
      setError('Укажи ссылку, которая начинается с https:// или http://.');
    }
  }

  return <div className="onboarding-attachments">
    <label className="onboarding-drop" htmlFor="setup-attachments">
      <Icon name="paperclip" /><span><strong>Прикрепить задание или материалы</strong><small>PDF, DOCX, TXT, MD</small></span>
    </label>
    <input className="sr-only" id="setup-attachments" type="file" multiple accept=".pdf,.docx,.txt,.md"
      onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
    <form className="onboarding-add-link" onSubmit={addLink}>
      <label className="sr-only" htmlFor="setup-material-link">Ссылка на материал</label>
      <input id="setup-material-link" placeholder="Ссылка на материал" maxLength={2048} value={link} onChange={event => setLink(event.target.value)} />
      <button type="submit" className="onboarding-text-link" disabled={!link.trim()}>Добавить ссылку</button>
    </form>
    <p className="onboarding-muted onboarding-attachment-note">Деморежим · сохраняются ссылки и сведения о файлах. Содержимое файлов не читается.</p>
    {error && <p role="alert" className="onboarding-error">{error}</p>}
    {materials.length > 0 && <ul className="onboarding-material-list" aria-label="Прикреплённые материалы">{materials.map(item => {
      const title = item.kind === 'file' ? item.name : item.url;
      return <li key={item.id}><Icon name={item.kind === 'file' ? 'document' : 'external'} />
        <span><strong>{title}</strong><small>{item.kind === 'file' ? item.format + ' · ' + displaySize(item.size) : 'Ссылка'}</small></span>
        <button type="button" className="onboarding-material-remove" aria-label={'Удалить: ' + title}
          onClick={() => onChange(materials.filter(material => material.id !== item.id))}>×</button>
      </li>;
    })}</ul>}
  </div>;
}
