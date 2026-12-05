import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import {
  allowedFileTypes, detailLimits, detailsForReview, projectDetailLabels, projectStages, reviewDescription,
  type DraftMaterial, type ProjectDetails, type ProjectDraft, type ProjectIntakeMode
} from '../../data/onboarding';

const fields = [
  ['name', 'Введите название проекта'], ['goal', 'Какого результата хотите достичь?'],
  ['stage', 'Выберите этап проекта'], ['deadline', 'Необязательно'], ['constraints', 'Необязательно']
] as const;
const modes = [['manual', 'pen', 'Вручную'], ['assistant', 'sparks', 'С помощью ИИ']] as const;
const starters = [
  ['У меня есть идея', projectStages[0]], ['У меня есть готовое задание', projectStages[1]],
  ['Мы уже разрабатываем продукт', projectStages[3]]
] as const;

export function ProjectIntake({ draft, mode, onSave, onDetailChange, onModeChange }: {
  draft: ProjectDraft;
  mode: ProjectIntakeMode;
  onSave: (draft: ProjectDraft) => boolean;
  onDetailChange: <K extends keyof ProjectDetails>(key: K, value: ProjectDetails[K]) => void;
  onModeChange: (mode: ProjectIntakeMode) => void;
}) {
  const details = detailsForReview(draft);
  const hasSuggestions = Object.keys(draft.suggestions).length > 0;
  const setMaterials = (materials: DraftMaterial[]) => onSave({ ...draft, materials });

  return <section className="project-intake" aria-labelledby="project-intake-heading">
    <header className="project-intake-heading">
      <h2 id="project-intake-heading">Над чем будем работать?</h2>
      <fieldset className="project-intake-mode">
        <legend className="sr-only">Способ заполнения сведений</legend>
        {modes.map(([value, icon, label]) => <label key={value}>
          <input type="radio" className="sr-only" name="project-intake-mode" checked={mode === value}
            onChange={() => onModeChange(value)} />
          <span><Icon name={icon} />{label}</span>
        </label>)}
      </fieldset>
    </header>
    {mode === 'manual' ? <div className="project-intake-manual onboarding-scroll">
      <div className="project-intake-fields">
        {hasSuggestions && <p className="onboarding-muted">Проверь предложенные значения. «Далее» подтвердит данные формы.</p>}
        {fields.map(([key, placeholder]) => {
          const id = 'setup-field-' + key;
          const value = details[key];
          const suggestion = draft.suggestions[key];
          const conflicts = suggestion && draft.details[key] && draft.details[key] !== suggestion;
          return <div className="task-field" key={key}>
            <label htmlFor={id}>{projectDetailLabels[key]}</label>
            {key === 'stage' ? <select id={id} value={value} onChange={event => {
              onDetailChange(key, projectStages.find(item => item === event.target.value) ?? '');
            }}>
              <option value="">{placeholder}</option>
              {projectStages.map(stage => <option key={stage}>{stage}</option>)}
            </select> : key === 'goal'
              ? <textarea id={id} rows={2} placeholder={placeholder} maxLength={detailLimits[key]} value={value}
                onChange={event => onDetailChange(key, event.target.value)} />
              : <input id={id} placeholder={placeholder} maxLength={detailLimits[key]} value={value}
                onChange={event => onDetailChange(key, event.target.value)} />}
            {conflicts && <div className="project-intake-suggestion">
              <span>ИИ предлагает: {suggestion}</span>
              <button type="button" className="onboarding-text-link" aria-label={'Применить предложение: ' + projectDetailLabels[key]}
                onClick={() => onDetailChange(key, suggestion)}>Применить</button>
            </div>}
          </div>;
        })}
        <SetupMaterials materials={draft.materials} onChange={setMaterials} />
      </div>
    </div> : <IntakeChat draft={draft} hasSuggestions={hasSuggestions} onSave={onSave}
      onReview={() => onModeChange('manual')} onMaterialsChange={setMaterials} />}
  </section>;
}

function IntakeChat({ draft, hasSuggestions, onSave, onReview, onMaterialsChange }: {
  draft: ProjectDraft;
  hasSuggestions: boolean;
  onSave: (draft: ProjectDraft) => boolean;
  onReview: () => void;
  onMaterialsChange: (materials: DraftMaterial[]) => void;
}) {
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const count = draft.messages.length;
  const active = count > 0;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [count]);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const description = draft.input.trim();
    if (!description) return;
    const { suggestions, reply } = reviewDescription(draft, description);
    if (onSave({ ...draft, input: '', suggestions, stepComplete: draft.stepComplete && !Object.keys(suggestions).length,
      messages: [...draft.messages, { id: crypto.randomUUID(), description, reply }] })) {
      field.current?.focus();
    }
  }

  return <div className={'project-intake-chat' + (active ? ' project-intake-chat-active' : ' onboarding-scroll')}>
    {active ? <div ref={log} className="onboarding-chat-log onboarding-scroll" role="log"
      aria-label="История знакомства с проектом" tabIndex={0}>
      {draft.messages.map(message => <article key={message.id}>
        <p className="onboarding-chat-user">{message.description}</p>
        <p className="onboarding-chat-answer"><Icon name="sparks" /><span>{message.reply}</span></p>
      </article>)}
    </div> : <div className="project-intake-chat-intro">
      <img src="./assets/signal.svg" alt="" />
      <h3>Расскажи о своей идее</h3>
      <p>Я помогу сформулировать цели, уточнить требования и определить текущий этап проекта.</p>
    </div>}
    {active && hasSuggestions && <button type="button" className="onboarding-text-link project-intake-review" onClick={onReview}>
      Проверить сведения <Icon name="arrow" />
    </button>}
    <div className="onboarding-compose">
      <form id="setup-intake-message" onSubmit={send}>
        <label className="sr-only" htmlFor="project-description">Описание проекта</label>
        <textarea ref={field} id="project-description" placeholder="Опиши свой проект…" rows={active ? 2 : 3}
          maxLength={5000} value={draft.input} onChange={event => onSave({ ...draft, input: event.target.value })}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }} />
      </form>
      <SetupMaterials materials={draft.materials} onChange={onMaterialsChange} sendButton={
        <button className="project-intake-send" type="submit" form="setup-intake-message" aria-label="Отправить описание"
          title="Отправить описание" disabled={!draft.input.trim()}><Icon name="arrow" /></button>
      } />
    </div>
    {!active && <div className="project-intake-starters">{starters.map(([label, stage]) =>
      <button key={stage} className="onboarding-text-link" type="button" onClick={() => {
        if (onSave({ ...draft, input: ('Этап: ' + stage + '\n' + draft.input).slice(0, 5000) })) field.current?.focus();
      }}><Icon name="external" />{label}</button>
    )}</div>}
  </div>;
}

function displaySize(bytes: number) {
  const format = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
  return bytes < 1024 ? bytes + ' Б' : bytes < 1024 * 1024
    ? format.format(bytes / 1024) + ' КБ' : format.format(bytes / (1024 * 1024)) + ' МБ';
}
function SetupMaterials({ materials, onChange, sendButton }: {
  materials: DraftMaterial[];
  onChange: (materials: DraftMaterial[]) => void;
  sendButton?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [addingLink, setAddingLink] = useState(false);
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
      setAddingLink(false);
      setExpanded(false);
      setError('');
    } catch {
      setError('Укажи ссылку, которая начинается с https:// или http://.');
    }
  }

  return <div className="onboarding-attachments">
    <div className="project-intake-material-actions">
      <button type="button" className={sendButton ? 'project-intake-paperclip' : 'task-button task-secondary'}
        aria-expanded={expanded} aria-controls="setup-material-options" title="Прикрепить материалы"
        onClick={() => setExpanded(!expanded)}>
        <Icon name="paperclip" /><span className={sendButton ? 'sr-only' : undefined}>Прикрепить материалы</span>
      </button>
      {sendButton}
    </div>
    <input ref={input} hidden id="setup-attachments" type="file" multiple accept=".pdf,.docx,.txt,.md"
      onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
    <div id="setup-material-options" hidden={!expanded}>
      <div className="project-intake-material-options">
        <button className="onboarding-text-link" type="button" onClick={() => input.current?.click()}>Прикрепить файл</button>
        <button className="onboarding-text-link" type="button" aria-expanded={addingLink}
          onClick={() => setAddingLink(!addingLink)}>Добавить ссылку</button>
      </div>
      {addingLink && <form className="onboarding-add-link" onSubmit={addLink}>
        <label className="sr-only" htmlFor="setup-material-link">Ссылка на материал</label>
        <input id="setup-material-link" placeholder="Ссылка на материал" maxLength={2048} value={link}
          onChange={event => setLink(event.target.value)} />
        <button type="submit" className="onboarding-text-link" disabled={!link.trim()}>Сохранить ссылку</button>
      </form>}
      <p className="onboarding-muted onboarding-attachment-note">PDF, DOCX, TXT и MD. Сохраняются ссылки и сведения о файлах.</p>
    </div>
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
