import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import type { Decision, Task, TaskDocument, TaskProgress, WorkResult } from '../../data/model';
import { canComplete, canWork, createAgentPrompt, documentsFor, saveWorkResult, statusLabels } from '../../data/taskService';
import type { TaskProgressStore } from '../../data/useTaskProgress';
import { Icon } from '../../components/Icon';
import { TaskMentor } from './TaskMentor';
import { AgentPrompt, TaskDialog, TaskResult } from './TaskDialogs';

type Overlay = { type: 'document'; document: TaskDocument } | { type: 'result' };

function Dependencies({ task, onSource }: { task: Task; onSource: (source: TaskDocument) => void }) {
  if (!task.dependencies.length && !task.next) return null;
  return <ol className="task-chain" aria-label="Цепочка зависимостей">
    {task.dependencies.map(dependency => {
      const content = <><Icon name={dependency.satisfied ? 'check' : 'square-check'} />{dependency.label}
        <span className="sr-only"> · {dependency.satisfied ? 'выполнено' : 'ожидается'}</span></>;
      const source = dependency.source;
      return <li className="task-chain-node" key={dependency.label}>
        {source ? <button type="button" onClick={() => onSource(source)}>{content}</button> : <span>{content}</span>}
      </li>;
    })}
    <li className="task-chain-node task-chain-current" aria-current="step"><span><Icon name="layers" />Твоя задача · {task.id}</span></li>
    {task.next && <li className="task-chain-node"><span><span className="chain-pending" aria-hidden="true" />{task.next}</span></li>}
  </ol>;
}

export function TaskDetails({ task, store, decision }: {
  task: Task; store: TaskProgressStore; decision?: Decision;
}) {
  const progress = store.get(task);
  const [query, setQuery] = useSearchParams();
  const projectSearch = useLocation().state?.projectMaterialSearch;
  const [overlay, setOverlay] = useState<Overlay>();
  const dirtyResult = useRef(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  function closeResult() {
    if (dirtyResult.current) setConfirmDiscard(true);
    else setOverlay(undefined);
  }
  const mentorTrigger = useRef<HTMLElement | null>(null);
  const available = canWork(task, progress);
  const source = task.document;
  const panel = query.get('panel');
  const agentOpen = available && panel === 'agent';
  const documentFromChat = panel === 'document' && documentsFor(task).find(item => item.id === query.get('doc'));
  const decisionFromChat = panel === 'decision' ? decision : undefined;
  const viewedDocument = overlay?.type === 'document' ? overlay.document : documentFromChat;
  const focusCriteria = query.get('focus') === 'criteria';
  useEffect(() => {
    if (focusCriteria) document.getElementById('task-criteria-title')?.focus();
  }, [focusCriteria]);
  const reviewing = progress.status === 'in-review';
  const openDocument = (document: TaskDocument) => setOverlay({ type: 'document', document });
  const update = (change: (current: TaskProgress) => TaskProgress) => store.update(task, change);
  function closeLinkedSource() {
    const next = new URLSearchParams(query);
    next.delete('panel');
    next.delete('doc');
    setQuery(next, { replace: true, preventScrollReset: true });
  }
  function agentPanel(open: boolean) {
    const next = new URLSearchParams(query);
    if (open) {
      mentorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      next.set('panel', 'agent');
    } else {
      next.delete('panel');
      const previous = mentorTrigger.current;
      requestAnimationFrame(() => {
        const focusTarget = previous?.isConnected ? previous : document.getElementById('task-title');
        focusTarget?.focus({ preventScroll: true });
      });
      mentorTrigger.current = null;
    }
    setQuery(next, { replace: true, preventScrollReset: true });
  }
  function startWork() {
    return available && progress.status === 'available' &&
      update(current => canWork(task, current) && current.status === 'available' ? { ...current, status: 'in-progress' } : current);
  }
  function saveResult(result: WorkResult, send: boolean) {
    if (!available || (send && progress.status !== 'in-progress')) return false;
    return update(current => saveWorkResult(current, result, send));
  }
  function returnToWork() {
    if (reviewing && update(current => ({ ...current, status: 'in-progress' }))) setOverlay(undefined);
  }
  function complete() {
    if (canComplete(task, progress) && update(current => ({ ...current, status: 'done' }))) setOverlay(undefined);
  }

  return <section className="tasks-view task-details" aria-labelledby="task-title">
    <div className="task-detail-nav">
      <Link className="task-back" to="/tasks"><Icon name="arrow" />Все задачи</Link>
      {typeof projectSearch === 'string' && <Link className="task-back" to={{ pathname: '/project', search: projectSearch }}>
        <Icon name="arrow" />К материалу проекта
      </Link>}
      <Link className="task-back task-chat-link" to={`/assistant?task=${encodeURIComponent(task.id)}`}>
        <Icon name="sparks" />Обсудить с ИИ-тимлидом
      </Link>
    </div>
    <h1 id="task-title">{task.title}</h1>
    <p className={`task-detail-status task-status--${progress.status}`} role="status">
      {task.id} · {progress.status === 'available' ? 'Доступна к выполнению' : statusLabels[progress.status]}
    </p>
    <Dependencies task={task} onSource={openDocument} />
    {task.blocker && progress.status === 'blocked' && <p className="task-message task-blocker" role="status">{task.blocker}</p>}
    {store.error && <p className="task-message" role="alert">{store.error}</p>}
    <div className="task-detail-columns">
      <div className="task-requirements">
        <section aria-labelledby="task-requirements-title">
          <h2 id="task-requirements-title">Требования</h2>
          <p>{task.description}</p>
          {source && <button className="task-source" type="button" onClick={() => openDocument(source)}>
            {source.title} <Icon name="external" />
          </button>}
        </section>
        <section aria-labelledby="task-criteria-title">
          <h2 id="task-criteria-title" tabIndex={focusCriteria ? -1 : undefined}>Критерии приёмки</h2>
          <ul className="task-criteria">{task.criteria.map(criterion => <li key={criterion.id}>
            <label><input type="checkbox" checked={Boolean(progress.selfChecks?.[criterion.id])} disabled={!available}
              onChange={event => {
                const checked = event.target.checked;
                update(current => ({ ...current, selfChecks: { ...current.selfChecks, [criterion.id]: checked } }));
              }} />{criterion.label}</label>
          </li>)}</ul>
        </section>
        {available && progress.status === 'available' && <button className="task-button task-secondary task-start" type="button"
          onClick={() => update(current => canWork(task, current) && current.status === 'available' ? { ...current, status: 'in-progress' } : current)}>
          Начать выполнение
        </button>}
        {reviewing && <button className="task-button task-primary task-start" type="button" onClick={() => setOverlay({ type: 'result' })}>
          Открыть ручную приёмку
        </button>}
      </div>
      {progress.status !== 'done' && <TaskMentor task={task} progress={progress} agentAllowed={available}
        onMode={mode => update(current => ({ ...current, mode }))}
        onStep={step => update(current => ({ ...current, step }))}
        onAgent={() => agentPanel(true)} onResult={() => setOverlay({ type: 'result' })} />}
      {progress.status === 'done' && <button className="task-button task-secondary task-result-view" type="button"
        onClick={() => setOverlay({ type: 'result' })}>Посмотреть результат</button>}
    </div>
    {viewedDocument && <TaskDialog title={viewedDocument.title}
      onClose={overlay?.type === 'document' ? () => setOverlay(undefined) : closeLinkedSource}>
      <p className="task-dialog-summary">{viewedDocument.body}</p>
    </TaskDialog>}
    {overlay?.type === 'result' && <TaskDialog title={reviewing ? 'Приёмка результата' : available ? 'Передать результат' : 'Результат задачи'}
      className={reviewing ? 'task-dialog-review' : undefined} onClose={closeResult}>
      {store.error && <p role="alert">{store.error}</p>}
      <TaskResult onDirty={value => { dirtyResult.current = value; }} task={task} progress={progress} editable={available}
        onStart={startWork} onSave={result => saveResult(result, false)} onReview={result => saveResult(result, true)}
        onChange={update} onReturn={returnToWork} onComplete={complete} />
    </TaskDialog>}
    {confirmDiscard && <TaskDialog title="Закрыть без сохранения?" onClose={() => setConfirmDiscard(false)}>
      <p>Введённые изменения результата будут потеряны.</p>
      <div className="task-dialog-actions">
        <button type="button" className="task-button task-secondary" autoFocus onClick={() => setConfirmDiscard(false)}>Продолжить редактирование</button>
        <button type="button" className="task-button task-primary" onClick={() => {
          dirtyResult.current = false; setConfirmDiscard(false); setOverlay(undefined);
        }}>Не сохранять</button>
      </div>
    </TaskDialog>}
    {decisionFromChat && <TaskDialog title="Решение команды" onClose={closeLinkedSource}>
      <p className="task-dialog-summary">{decisionFromChat.description}</p>
      {source && <button type="button" className="task-source" onClick={() => {
        closeLinkedSource(); openDocument(source);
      }}>{source.title} <Icon name="external" /></button>}
    </TaskDialog>}
    {agentOpen && <TaskDialog title="Подготовить задание агенту" onClose={() => agentPanel(false)}>
      {store.error && <p role="alert">{store.error}</p>}
      <AgentPrompt task={task} prompt={progress.prompt ?? createAgentPrompt(task, progress.mode)}
        onChange={prompt => update(current => ({ ...current, prompt }))} />
    </TaskDialog>}
  </section>;
}
