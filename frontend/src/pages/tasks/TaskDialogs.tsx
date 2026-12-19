import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import type { CriterionStatus, Task, TaskProgress, WorkResult } from '../../data/model';
import { canComplete, emptyResult, uncheckedReview } from '../../data/taskService';

export function TaskDialog({ title, children, onClose, onEscape = onClose, className, titleIcon, initialFocus }: {
  title: string; children: ReactNode; onClose: () => void; onEscape?: () => void; className?: string; titleIcon?: IconName;
  initialFocus?: RefObject<HTMLElement | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = dialog.current!;
    const previous = document.activeElement;
    el.showModal();
    initialFocus?.current?.focus({ preventScroll: true });
    return () => {
      if (el.open) el.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [initialFocus]);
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
    <p className="task-dialog-summary">{task.id} · {task.title}. {fromServer ? 'Составлено по данным сервера. Скопируй и передай агенту вручную: здесь он не запускается.' : 'Демонстрационный шаблон. Текст можно скопировать, агент не запускается.'}</p>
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

export function TaskResult({ task, progress, editable, onStart, onSave, onReview, onChange, onReturn, onComplete, onDirty }: {
  task: Task; progress: TaskProgress; editable: boolean;
  onStart: () => boolean;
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
  const beforeStart = progress.status === 'available';
  const description = useRef<HTMLTextAreaElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const actionFromForm = useRef(false);

  useEffect(() => {
    if (reviewing && actionFromForm.current) {
      reviewHeading.current?.focus();
      actionFromForm.current = false;
    }
  }, [reviewing]);

  function nextAction() {
    if (beforeStart) {
      if (onStart()) {
        setFeedback('Задача взята в работу.');
        if (!evidence) description.current?.focus();
      }
    } else if (onReview(result)) {
      actionFromForm.current = true;
      onDirty?.(false);
      setFeedback('Результат передан на ручную приёмку.');
    }
  }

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
        : <textarea rows={key === 'output' ? 4 : 2} ref={key === 'description' ? description : undefined}
          readOnly={!editable} value={result[key]}
          onChange={event => edit(key, event.target.value)} />}
    </label>)}</div> : <p className="task-message">Сохранённого результата пока нет.</p>;

  return <>
    {!reviewing && fields}
    {editable && <>
      <p className="task-hint" id="result-next-hint">
        {beforeStart ? 'Сохрани черновик или начни работу прямо здесь, чтобы передать результат на приёмку.' :
          'Достаточно описания, текста результата или ссылки. Дальше результат проверит человек.'}
      </p>
      <div className="task-dialog-actions result-actions">
        <button className="task-button task-primary" type="button" disabled={!beforeStart && !evidence}
          aria-describedby="result-next-hint" onClick={nextAction}>
          {beforeStart ? 'Начать выполнение' : 'Отправить на приёмку'}
        </button>
        <button className="task-button task-secondary" type="button" disabled={!evidence}
          onClick={() => {
            if (onSave(result)) { onDirty?.(false); setFeedback(beforeStart ? 'Черновик сохранён.' : 'Результат сохранён.'); }
          }}>{beforeStart ? 'Сохранить черновик' : 'Сохранить результат'}</button>
      </div>
    </>}
    <p role="status">{feedback}</p>
    {(reviewing || done) && <section className="task-review" aria-label="Ручная приёмка">
      <div className="review-scroll">
        {reviewing && <details className="review-evidence">
          <summary>Приложенный результат</summary>{fields}
        </details>}
        <div className="review-heading-row">
          <h3 ref={reviewHeading} tabIndex={-1}>Ручная приёмка</h3>
          <p className="review-progress">Подтверждено {task.criteria.filter(item => progress.reviews[item.id]?.status === 'passed').length}/{task.criteria.length}</p>
        </div>
        <p className="task-dialog-summary">Отдельно подтверди каждый критерий. Если чего-то не хватает, оставь комментарий.</p>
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
            {(reviewing || review.comment) && <details className="review-comment"
              open={review.status === 'failed' || review.status === 'insufficient' || Boolean(review.comment) || undefined}>
              <summary>{review.comment || review.status === 'failed' || review.status === 'insufficient' ? 'Комментарий' : 'Добавить комментарий'}</summary>
              <label className="task-field"><span className="sr-only">Комментарий к проверке</span>
                <textarea rows={2} value={review.comment} readOnly={!reviewing}
                  onChange={event => save({ comment: event.target.value })} /></label>
            </details>}
          </fieldset>;
        })}
      </div>
      {reviewing && <div className="task-dialog-actions review-actions">
        <button className="task-button task-secondary" type="button" onClick={onReturn}>Вернуть на доработку</button>
        <button className="task-button task-primary" type="button" disabled={!canComplete(task, progress)} onClick={onComplete}>Завершить задачу</button>
        {!canComplete(task, progress) && <p className="mentor-explanation">Для завершения подтверди все критерии.</p>}
      </div>}
    </section>}
  </>;
}
