import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import type { CriterionStatus, Task, TaskProgress, WorkResult } from '../../data/model';
import { canComplete, emptyResult, uncheckedReview } from '../../data/taskService';

export function TaskDialog({ title, children, onClose, onEscape = onClose, className, titleIcon }: {
  title: string; children: ReactNode; onClose: () => void; onEscape?: () => void; className?: string; titleIcon?: IconName;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = dialog.current!;
    const previous = document.activeElement;
    el.showModal();
    return () => {
      if (el.open) el.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog className={className ? 'task-dialog ' + className : 'task-dialog'} ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onEscape(); }}>
    <header className="task-dialog-heading">
      <h2 id={titleId}>{titleIcon && <Icon name={titleIcon} />}{title}</h2>
      <button type="button" aria-label="Закрыть окно" onClick={onClose}>×</button>
    </header>
    {children}
  </dialog>;
}

export function AgentPrompt({ task, prompt, onChange, fromServer }: { task: Pick<Task, 'id' | 'title'>; fromServer?: boolean; prompt: string; onChange: (value: string) => void }) {
  const [feedback, setFeedback] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setFeedback('Поручение скопировано.');
    } catch {
      // The sandbox can deny Clipboard API access while allowing a user-initiated selection copy.
      field.current?.select();
      try {
        if (document.execCommand('copy')) {
          setFeedback('Поручение скопировано.');
          return;
        }
      } catch { /* Keep the text selected for manual copy. */ }
      setFeedback('Автокопирование недоступно. Скопируй выделенный текст вручную.');
    }
  }
  return <>
    <p className="task-dialog-summary">{task.id} · {task.title}. {fromServer ? 'Составлено по данным сервера. Отредактируй и передай агенту вручную.' : 'Поручение подготовлено по демонстрационному шаблону.'}</p>
    <label className="task-field">Текст поручения<textarea ref={field} value={prompt} rows={12}
      onChange={event => { onChange(event.target.value); setFeedback(''); }} /></label>
    <div className="task-dialog-actions">
      <button type="button" className="task-button task-primary" disabled={!prompt.trim()} onClick={() => void copy()}>Копировать</button>
      <span role="status">{feedback}</span>
    </div>
  </>;
}

const resultFields = [
  ['description', 'Описание выполненной работы'],
  ['output', 'Код или текстовый результат'],
  ['link', 'Ссылка на коммит или Pull Request'],
  ['comment', 'Комментарий']
] as const;
const reviewLabels: Record<CriterionStatus, string> = {
  unchecked: 'Не проверен', passed: 'Выполнен', failed: 'Не выполнен', insufficient: 'Недостаточно данных'
};

export function TaskResult({ task, progress, editable, onSave, onReview, onChange, onReturn, onComplete, onDirty }: {
  task: Task; progress: TaskProgress; editable: boolean;
  onSave: (result: WorkResult) => boolean; onReview: (result: WorkResult) => boolean;
  onChange: (change: (item: TaskProgress) => TaskProgress) => boolean;
  onDirty?: (dirty: boolean) => void;
  onReturn: () => void; onComplete: () => void;
}) {
  const [result, setResult] = useState(progress.result ?? emptyResult);
  const [feedback, setFeedback] = useState('');
  const reviewing = progress.status === 'in-review';
  const done = progress.status === 'done';
  const evidence = Boolean(result.description.trim() || result.output.trim() || result.link.trim());
  const showForm = editable || Boolean(progress.result);

  function edit(key: keyof WorkResult, value: string) {
    const next = { ...result, [key]: value };
    setResult(next);
    onDirty?.(resultFields.some(([field]) => next[field] !== (progress.result ?? emptyResult)[field]));
    setFeedback('');
  }

  const fields = showForm ? <div className="result-fields">{resultFields.map(([key, label]) => <label key={key} className="task-field">{label}
      {key === 'link'
        ? <input type="text" inputMode="url" readOnly={!editable} value={result[key]}
          onChange={event => edit(key, event.target.value)} />
        : <textarea rows={key === 'output' ? 4 : 2} readOnly={!editable} value={result[key]}
          onChange={event => edit(key, event.target.value)} />}
    </label>)}</div> : <p className="task-message">Сохранённого результата пока нет.</p>;

  return <>
    {reviewing ? <details className="review-evidence">
      <summary>Приложенный результат</summary>{fields}
    </details> : fields}
    {editable && <div className="task-dialog-actions">
      <button className="task-button task-secondary" type="button" disabled={!evidence}
        onClick={() => { if (onSave(result)) { onDirty?.(false); setFeedback('Результат сохранён.'); } }}>Сохранить результат</button>
      <button className="task-button task-primary" type="button" disabled={!evidence || progress.status !== 'in-progress'}
        onClick={() => { if (onReview(result)) { onDirty?.(false); setFeedback('Результат передан на ручную приёмку.'); } }}>
        Проверить результат
      </button>
      {progress.status === 'available' && <p className="mentor-explanation">Для передачи на проверку сначала начни выполнение задачи.</p>}
    </div>}
    <p role="status">{feedback}</p>
    {(reviewing || done) && <section className="task-review" aria-label="Ручная приёмка">
      <h3>Ручная приёмка</h3>
      <p className="task-dialog-summary">Отметь критерии и оставь комментарии. Приложенный текст, код и ссылки остаются материалами для ручной проверки.</p>
      {task.criteria.map(criterion => {
        const review = progress.reviews[criterion.id] ?? uncheckedReview;
        function save(changes: Partial<typeof review>) {
          onChange(item => ({ ...item, reviews: { ...item.reviews, [criterion.id]: { ...(item.reviews[criterion.id] ?? uncheckedReview), ...changes } } }));
        }
        return <fieldset className="task-review-row" key={criterion.id}>
          <legend>{criterion.label}</legend>
          <label className="task-field">Состояние<select value={review.status} disabled={!reviewing}
            onChange={event => save({ status: event.target.value as CriterionStatus })}>
            {Object.entries(reviewLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="task-field">Комментарий к проверке<textarea rows={1} value={review.comment} readOnly={!reviewing}
            onChange={event => save({ comment: event.target.value })} /></label>
        </fieldset>;
      })}
      {reviewing && <div className="task-dialog-actions">
        <button className="task-button task-secondary" type="button" onClick={onReturn}>Вернуть на доработку</button>
        <button className="task-button task-primary" type="button" disabled={!canComplete(task, progress)} onClick={onComplete}>Завершить задачу</button>
        {!canComplete(task, progress) && <p className="mentor-explanation">Для завершения подтверди все критерии.</p>}
      </div>}
    </section>}
  </>;
}
