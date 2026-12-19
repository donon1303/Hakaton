import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { api, identity, problem, type ServerTask, type Submission, type SubmissionFields, type Feedback } from '../../data/projectApi';
import { TaskDialog } from '../tasks/TaskDialogs';
import { BriefDialog, dateLabel, Loading, SourceDialog, useResource } from './Resources';

export const taskLink = (id: string) => '/server/tasks/' + encodeURIComponent(id);
export const statusName = { ready: 'Доступна', in_progress: 'В работе', review: 'На проверке',
  blocked: 'Заблокирована', planned: 'В плане', done: 'Готово' };

export function List({ tasks, all = false }: { tasks: ServerTask[]; all?: boolean }) {
  const [filter, setFilter] = useState('');
  const mine = tasks.filter(t => all || t.assignee?.id === identity);
  const visible = mine.filter(t => [t.title, t.id, t.assignee?.name, statusName[t.status]]
    .some(value => value?.toLocaleLowerCase('ru').includes(filter.trim().toLocaleLowerCase('ru'))));
  return <>
    <div className="server-row">
      {all ? <h2>Задачи команды</h2> : <h1>Мои задачи</h1>}
      {mine.length > 1 && <label className="server-search"><Icon name="search" /><input type="search"
        aria-label="Найти задачу" placeholder="Номер, статус, название" value={filter} onChange={e => setFilter(e.target.value)} /></label>}
    </div>
    <div className="server-list">{visible.map(task => <Link key={task.id} to={taskLink(task.id)}>
      <span>{task.id}</span><strong>{task.title}</strong>{all && <small>{task.assignee?.name ?? 'Без исполнителя'}</small>}
      <span className="server-status" data-state={task.status}>{statusName[task.status]}</span>
    </Link>)}</div>
    {!visible.length && <p role="status">{mine.length ? 'Совпадений нет. Попробуй другой запрос.' : 'Задач пока нет.'}</p>}
  </>;
}

export type Sync = { busy: boolean; refresh: () => void; revision: number };

export function Selected({ tasks, sync }: { tasks: ServerTask[]; sync: Sync }) {
  const { taskId } = useParams();
  const task = tasks.find(t => t.id === taskId);
  return <><Link to="/server/tasks" className="server-back">← Все мои задачи</Link>
    {task ? <TaskView key={task.id} task={task} sync={sync} /> : <h1>Задача не найдена</h1>}</>;
}

function DecisionSource({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const result = useResource(id, signal => api.decision(id, signal));
  const record = result.data;
  const doc = record?.document;
  return <>
    <Loading {...result} />
    {record && <p>{record.status === 'confirmed' ? 'Решение команды: ' : 'Не подтверждено: '}{record.title}</p>}
    {doc && <button className="task-source" onClick={() => setOpen(true)}><Icon name="document" />{doc.title}</button>}
    {open && doc && <SourceDialog source={doc} close={() => setOpen(false)} />}
  </>;
}

function TaskView({ task, sync }: { task: ServerTask; sync: Sync }) {
  const [brief, setBrief] = useState(false);
  const [explain, setExplain] = useState(false);
  const availability = typeof task.availableBecause === 'string' && task.availableBecause.trim()
    && task.status !== 'blocked' && task.status !== 'planned' ? task.availableBecause.trim() : '';
  const availabilityLabel = task.status === 'done' ? 'Как разблокировали ' + task.id + '?' : 'Почему задача доступна?';
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [form, setForm] = useState(false);
  const [checked, setChecked] = useState<number[]>([]);
  const history = useResource(task.id + ':' + sync.revision, signal => api.submissions(task.id, signal));
  const mine = task.assignee?.id === identity;
  const work = ['ready', 'in_progress'].includes(task.status);
  const hasResult = !!history.data?.length || !!task.result;
  const busy = sending || sync.busy;

  async function change(status: ServerTask['status']) {
    if (busy) return;
    setSending(true); setError('');
    try {
      if (status === 'done') {
        // The API has no If-Match header. Re-read both resources immediately
        // before acceptance rather than approving a revision we haven't seen.
        const [latest, submissions] = await Promise.all([
          api.detail(task.id), api.submissions(task.id)
        ]);
        if (latest.status !== 'review' || latest.assignee?.id !== identity
          || latest.projectId !== task.projectId || latest.result !== task.result
          || JSON.stringify(latest.acceptanceCriteria) !== JSON.stringify(task.acceptanceCriteria)
          || submissions.at(-1)?.id !== history.data?.at(-1)?.id) {
          sync.refresh();
          throw new Error('За время проверки задача изменилась. Сверь новый результат с критериями.');
        }
      }
      await api.status(task.id, status);
      setConfirm(false); setChecked([]);
      sync.refresh();
    } catch (err) { setError(problem(err)); setConfirm(false); }
    finally { setSending(false); }
  }
  return <>
    <div className="server-meta"><strong>{task.id}</strong>
      <span className="server-status" data-state={task.status}>{statusName[task.status]}</span>
      {task.assignee?.name || 'Без исполнителя'}
      {availability && <button type="button" className="task-context-link" aria-haspopup="dialog"
        onClick={() => setExplain(true)}>{availabilityLabel}</button>}
    </div>
    <h1>{task.title}</h1><p className="server-lead">{task.description}</p>
    <div className="server-columns">
      <section className="server-main">
        <div className="server-row"><h2>Критерии приёмки</h2>
          {mine && work && <span>Самопроверка · {checked.length}/{task.acceptanceCriteria.length}</span>}</div>
        {task.acceptanceCriteria.map((criterion, index) =>
          mine && work ? <label key={index} className="server-check">
            <input type="checkbox" checked={checked.includes(index)} onChange={e => setChecked(e.target.checked
              ? [...checked, index] : checked.filter(item => item !== index))} />{criterion}
          </label> : <p key={index}>{index + 1}. {criterion}</p>)}
        {!task.acceptanceCriteria.length && <p>Команда ещё не добавила критерии.</p>}
        {task.result && <div className="server-copy">{task.result}</div>}
        <h2>Результаты</h2>
        <Loading {...history} />
        {history.data?.length === 0 && <p>Пока ничего не приложено.</p>}
        {history.data?.slice().reverse().map((item, index) =>
          <Result key={item.id} item={item} latest={index === 0} busy={busy} />)}
      </section>
      <aside className="server-aside">
        <h2>{task.status === 'blocked' ? 'Что мешает начать' : task.status === 'done' ? 'Задача завершена' : 'Следующий шаг'}</h2>
        <p>{task.status === 'blocked' ? 'Ожидаем: ' + (task.dependsOn.join(', ') || 'подтверждение команды')
          : task.status === 'review' ? 'Проверь результат вручную. ИИ не принимает решение за тебя.'
          : task.status === 'done' ? 'Результат принят. Статус сохранён на сервере.'
          : task.status === 'in_progress' ? 'Приложи результат и передай задачу на проверку.'
          : task.nextStep}</p>
        {task.unblockedBy && <DecisionSource id={task.unblockedBy} />}
        {mine && <>
          {task.status === 'planned' && <button className="task-button task-primary" disabled={busy} onClick={() => void change('ready')}>Подготовить к работе</button>}
          {task.status === 'ready' && <button className="task-button task-primary" disabled={busy} onClick={() => void change('in_progress')}>Взять в работу</button>}
          {task.status === 'in_progress' && <>
            <button className={'task-button ' + (hasResult ? 'task-secondary' : 'task-primary')} disabled={busy || history.loading || !!history.error}
              onClick={() => setForm(true)}><Icon name="paperclip" />Приложить результат</button>
            {hasResult && <button className="task-button task-primary" disabled={busy} onClick={() => void change('review')}>На проверку</button>}
          </>}
          {task.status === 'review' && <>
            <button className="task-button task-primary" disabled={busy || !hasResult || history.loading || !!history.error} onClick={() => setConfirm(true)}>Завершить задачу</button>
            <button className="task-button task-secondary" disabled={busy} onClick={() => void change('in_progress')}>Вернуть в работу</button>
          </>}
          {work && <button className="task-button task-secondary" disabled={busy} onClick={() => setBrief(true)}>
            <Icon name="sparks" />Подготовить задание агенту</button>}
        </>}
        {sending && <p role="status">Сохраняем…</p>}
        {error && <p role="alert">{error}</p>}
      </aside>
    </div>
    {explain && availability && <TaskDialog title={availabilityLabel} onClose={() => setExplain(false)}>
      <p className="task-dialog-summary">{availability}</p>
      {task.status !== 'done' && task.nextStep && <p>Следующий шаг: {task.nextStep}</p>}
    </TaskDialog>}
    {brief && <BriefDialog task={task} close={() => setBrief(false)} />}
    {form && <SubmissionForm task={task} busy={sync.busy} close={() => setForm(false)} refresh={history.retry} />}
    {confirm && task.status === 'review' && <Approval key={history.data?.at(-1)?.id ?? task.result}
      task={task} latest={history.data?.at(-1)} disabled={busy || !hasResult || history.loading || !!history.error}
      sending={sending} close={() => { if (!sending) setConfirm(false); }} accept={() => void change('done')} />}
  </>;
}

function Approval({ task, latest, disabled, sending, close, accept }: {
  task: ServerTask; latest?: Submission; disabled: boolean; sending: boolean; close: () => void; accept: () => void;
}) {
  const [verified, setVerified] = useState<number[]>([]);
  const criteria = task.acceptanceCriteria.length ? task.acceptanceCriteria : ['Я проверил результат вручную'];
  const summary = latest ? [latest.description, latest.commitUrl, latest.pullRequestUrl, latest.comment].filter(Boolean).join('\n') : task.result;
  return <TaskDialog title="Принять результат?" onClose={close}>
    <div className="server-copy">{summary}</div>
    <p>Отметь, что проверил по последней версии. Самопроверка и совет ИИ не заменяют приёмку.</p>
    {criteria.map((criterion, i) => <label key={i} className="server-check">
      <input type="checkbox" checked={verified.includes(i)} disabled={disabled}
        onChange={e => setVerified(e.target.checked ? [...verified, i] : verified.filter(n => n !== i))} />{criterion}
    </label>)}
    <p>Сервер сохранит статус «Готово» для {task.id}. Отменить его в приложении нельзя.</p>
    <div className="task-dialog-actions">
      <button className="task-button task-secondary" disabled={sending} onClick={close}>Отмена</button>
      <button className="task-button task-primary" disabled={disabled || verified.length !== criteria.length}
        onClick={accept}>{sending ? 'Сверяем результат…' : 'Подтвердить вручную'}</button>
    </div>
  </TaskDialog>;
}

function SubmissionForm({ task, close, refresh, busy }: { task: ServerTask; close: () => void; refresh: () => void; busy: boolean }) {
  const [fields, setFields] = useState<SubmissionFields>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [discard, setDiscard] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const dirty = Object.values(fields).some(item => item.trim());
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [dirty]);
  function leave() {
    if (pending) return;
    if (dirty) setDiscard(true); else close();
  }
  async function submit() {
    if (busy || pending || unknown) return;
    const body: SubmissionFields = {};
    for (const key of Object.keys(fields) as (keyof SubmissionFields)[]) {
      const value = fields[key]?.trim();
      if (value) body[key] = value;
    }
    if (!body.description && !body.commitUrl && !body.pullRequestUrl) {
      setError('Добавь описание результата или ссылку на работу.'); return;
    }
    for (const url of [body.commitUrl, body.pullRequestUrl]) {
      if (!url) continue;
      try {
        const parsed = new URL(url);
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
      } catch { setError('Нужна полная http(s)-ссылка без логина и пароля.'); return; }
    }
    setPending(true); setError('');
    try { await api.submit(task.id, body); refresh(); close(); }
    catch (cause) {
      // This endpoint is not idempotent. Don't resend if the response was lost.
      const message = problem(cause);
      if (!/^HTTP 4/.test(message)) { setUnknown(true); refresh(); }
      setError(message);
    } finally { setPending(false); }
  }
  return <TaskDialog title={'Результат · ' + task.id} onClose={leave}>
    {discard ? <><p>Закрыть без сохранения? Набранный текст пропадёт.</p>
      <div className="task-dialog-actions">
        <button className="task-button task-secondary" onClick={() => setDiscard(false)}>Продолжить</button>
        <button className="task-button task-primary" onClick={close}>Закрыть без сохранения</button>
      </div></> :
      <form className="server-form" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <p>Опиши, что сделал и как проверил. Можно приложить ссылку вместо описания.</p>
        {(['description', 'commitUrl', 'pullRequestUrl', 'comment'] as const).map(key => {
          const props = { value: fields[key] ?? '', disabled: pending, maxLength: key.endsWith('Url') ? 2083 : 12000,
            onChange: (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => setFields({ ...fields, [key]: e.target.value }) };
          return <label className="task-field" key={key}>
            {{ description: 'Что сделано', comment: 'Как проверено', commitUrl: 'Ссылка на коммит', pullRequestUrl: 'Ссылка на Pull Request' }[key]}
            {key.endsWith('Url') ? <input type="url" {...props} /> : <textarea rows={3} {...props} />}</label>;
        })}
        {error && <p role="alert">{error}</p>}
        {unknown ? <p>Скопируй текст и проверь историю результатов перед повторной отправкой.</p>
          : <button className="task-button task-primary" disabled={busy || pending}>{pending ? 'Сохраняем…' : 'Сохранить на сервере'}</button>}
      </form>}
  </TaskDialog>;
}

function Result({ item, latest, busy }: { item: Submission; latest: boolean; busy: boolean }) {
  const [feedback, setFeedback] = useState<Feedback>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function review() {
    if (pending || busy) return;
    setPending(true); setError('');
    try { setFeedback(await api.review(item.id)); } catch (cause) { setError(problem(cause)); }
    finally { setPending(false); }
  }
  return <details className="server-result" open={latest}>
    <summary>{latest ? 'Последний результат' : 'Результат'} · {dateLabel(item.createdAt)}</summary>
    <div className="server-copy">{[item.description, item.commitUrl, item.pullRequestUrl, item.comment].filter(Boolean).join('\n')}</div>
    {!feedback && (item.description || item.comment) && <>
      <p>Модель получит описание и комментарий. Код по ссылкам она не открывает.</p>
      <button type="button" className="task-source" disabled={pending || busy} onClick={() => void review()}>
        <Icon name="sparks" />{pending ? 'Проверяем текст…' : 'Запросить замечания ИИ'}</button>
    </>}
    {feedback && <div className="server-copy"><strong>Совет ИИ · не решение команды</strong>
      <p>{feedback.summary}</p>{feedback.findings.map((f, i) => <p key={i}>{f.criterion}: {f.comment}</p>)}</div>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
