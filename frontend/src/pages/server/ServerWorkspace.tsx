import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { OrbitalNavigation } from '../../components/OrbitalNavigation';
import { useTemporaryValue } from '../../components/useTemporaryValue';
import { api, apiBase, defaultProject, identity, loadSnapshot, problem, type Recap, type Snapshot, type Source } from '../../data/projectApi';
import { DependencyGraph, type NodeKey } from '../home/DependencyGraph';
import { TaskDialog } from '../tasks/TaskDialogs';
import { List, Selected, statusName, taskLink, type Sync } from './ServerTasks';
import { BriefDialog, dateLabel, Loading, SourceDialog, useResource } from './Resources';
import { ServerChat, useProjectChat } from './ServerChat';
import { useWorkspaceFocus } from '../../app/useWorkspaceFocus';
import { useServerConnection } from './connection';
import './server.css';

const clock = (date: Date) => date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
type Props = { leave: string; openDemo: () => void };

export default function ServerWorkspace({ leave, openDemo }: Props) {
  const [project, setProject] = useState(defaultProject);
  const resource = useResource(project, signal => loadSnapshot(project, signal));
  const { error: loadError, loading, retry } = resource;
  const connectionError = useServerConnection(retry);
  const error = loadError || connectionError;
  const data = resource.data;
  const noAccess = /^HTTP 40[134]/.test(loadError ?? '');
  const navigate = useNavigate();
  const location = useLocation();
  const [reconnect, setReconnect] = useState(false);
  const workspace = useWorkspaceFocus(location.pathname, location.search, !!data);

  useEffect(() => {
    // Recheck a decision when the presenter returns from the second client.
    if (location.pathname !== '/server') return;
    function refresh() { if (!document.hidden) retry(); }
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [location.pathname, project, retry]);

  const sync = { busy: loading || !!error, refresh: retry, revision: data?.fetched.getTime() ?? 0 };
  return <div className="screen compact-screen server">
    <header className="topbar">
      <div className="identity"><img src="./assets/signal.svg" alt="" /><span>AI TeamLead</span></div>
      {data && (data.projects.length > 1
        ? <select aria-label="Проект сервера" value={project} onChange={e => { setProject(e.target.value); navigate('/server'); }}>
          {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        : <Link className="server-project" to="/server/project">{data.recap.project.name}</Link>)}
      <div className="server-tools">
        <button className="workspace-source" onClick={() => setReconnect(true)} title="Источник данных">
          <span className="server-light" data-online={!!data && !error && !loading} />
          {noAccess ? 'Нет доступа' : error ? 'Нет связи' : loading ? 'Подключение…' : 'Сервер · Демо'}
        </button>
        {data && <button className="server-refresh" type="button" onClick={retry} disabled={loading}
          title={'Последняя синхронизация: ' + clock(data.fetched)} aria-label="Обновить данные">
          <svg viewBox="0 0 24 24" className="icon" aria-hidden="true"><path d="M20 10a8 8 0 1 0-.7 6M20 4v6h-6" /></svg>Обновить
        </button>}
        <Link to={leave}>Выйти</Link>
      </div>
    </header>
    {data && <OrbitalNavigation prefix="/server" />}
    <img className="foreground" src="./assets/foreground.svg" alt="" />
    {!data ? <main className="server-connecting">
      <Icon name="plug" />
      {loading && !connectionError ? <h1 role="status">Получаем сводку…</h1> : <>
        <h1>Не удалось открыть проект</h1><p role="alert">{error}</p>
        <p>{apiBase} · {project}</p>
        <div className="server-actions">
          <button className="task-button task-primary" disabled={loading} onClick={retry}>Повторить подключение</button>
          <button className="task-button task-secondary" onClick={openDemo}>Открыть локальное демо</button>
        </div></>}
    </main> : <main ref={workspace} className="workspace" key={project}>
      {error && <div className="server-alert" role="alert">
        <span>{error} Показан снимок на {clock(data.fetched)}. Изменения отключены.</span>
        <button className="task-source" disabled={loading} onClick={retry}>Повторить</button></div>}
      <ProjectSession data={data} sync={sync} />
    </main>}
    {reconnect && <TaskDialog title="Источник данных" onClose={() => setReconnect(false)}>
      <p className="task-dialog-summary">{apiBase}<br />Проект: {project} · Участник: {identity}</p>
      <p>Сервер использует тестовые роли, а не личный аккаунт. Изменения задач сохраняются в его базе.
        Локальные проекты и их история остаются на этом устройстве.</p>
      <div className="task-dialog-actions">
        <Link className="task-button task-secondary" to={leave}>Вернуться</Link>
        <button className="task-button task-primary" onClick={openDemo}>Открыть локальное демо</button>
      </div>
    </TaskDialog>}
  </div>;
}

// This subtree is keyed by project. Switching sections keeps the private chat;
// leaving the server workspace, losing access or changing project clears it.
function ProjectSession({ data, sync }: { data: Snapshot; sync: Sync }) {
  const chat = useProjectChat(data.recap.project.id, sync.busy);
  return <Routes>
    <Route index element={<RecapView data={data} sync={sync} />} />
    <Route path="tasks" element={<List tasks={data.tasks} />} />
    <Route path="tasks/:taskId" element={<Selected tasks={data.tasks} sync={sync} />} />
    <Route path="project" element={<ProjectView data={data} sync={sync} />} />
    <Route path="team" element={<Team data={data} />} />
    <Route path="assistant" element={<ServerChat chat={chat} />} />
    <Route path="*" element={<Navigate to="/server" replace />} />
  </Routes>;
}

function RecapView({ data: { recap, tasks }, sync }: { data: Snapshot; sync: Sync }) {
  const { user, briefing, decision } = recap;
  const [pulse, show] = useTemporaryValue<NodeKey>(1200);
  const [decisionOpen, setDecisionOpen] = useState(false);
  const [brief, setBrief] = useState(false);
  const [source, setSource] = useState<Source>();
  const navigate = useNavigate();
  const mine = tasks.filter(t => t.assignee?.id === user.id);
  const task = mine.find(t => t.id === recap.nextTask?.id && t.status === 'ready')
    ?? mine.find(t => t.status === 'in_progress') ?? mine.find(t => t.status === 'review')
    ?? mine.find(t => t.status === 'ready') ?? mine.find(t => t.status === 'blocked') ?? mine[0];
  const linked = task && decision?.status === 'confirmed' && decision.id === task.unblockedBy
    && recap.changes.some(item => item.decisionId === decision.id);
  const pending = briefing.status === 'needsClarification';
  const title = pending ? 'Ждём согласования' : briefing.status === 'empty' ? 'Ты в курсе событий' : 'Пока тебя не было, ' + user.name;
  const subtitle = pending ? 'Нужно решение команды.' + (briefing.responsible ? ' Ответственный: ' + briefing.responsible.name + '.' : '')
    : briefing.summary || 'С последнего просмотра новых изменений нет.';
  return <div className="server-home">
    <section className="server-brief">
      <div>
        <div className="server-meta"><Link to="/server/project">Новых событий: {briefing.unreadEventCount}</Link>
          <ReadButton recap={recap} sync={sync} /></div>
        <h1>{title}</h1>
        <p className="server-lead">{subtitle}</p>
      </div>
      {linked && task && decision ? <DependencyGraph
        description={'Решение команды «' + decision.title + '» открыло задачу ' + task.id}
        change={{ id: decision.id, label: 'Изменение', summary: decision.title }}
        decision={{ id: decision.id, label: 'Решение команды', summary: 'Подтверждено' }}
        task={{ id: task.id, statusLabel: task.statusLabel }} pulse={pulse} onPulse={key => {
          show(key);
          if (key === 'result') navigate(taskLink(task.id));
          else if (key === 'change') navigate('/server/project');
          else if (key === 'decision') setDecisionOpen(true);
        }} /> :
        <div className="server-focus">
          <Icon name={pending ? 'lock' : task?.status === 'done' ? 'check-check' : 'layers'} />
          <div><span>{task ? task.id + ' · ' + statusName[task.status] : 'Проект'}</span>
            <h2>{task?.title ?? 'На тебя пока нет задач'}</h2>
            {task && <p>{task.status === 'blocked' ? 'Обнови сводку после согласования.' :
              task.status === 'done' ? 'Результат принят.' : task.status === 'review' ? 'Задача ожидает ручной проверки.' : task.nextStep}</p>}
          </div>
        </div>}
      <div>
        {linked && task && <h2 className="server-next">{task.title}</h2>}
        <div className="server-actions">
          <Link to={task ? taskLink(task.id) : '/server/project'} className="task-button task-primary">
            {task ? 'Открыть задачу' : 'К проекту'}<Icon name="arrow" /></Link>
          {task && (task.status === 'ready' || task.status === 'in_progress') &&
            <button className="task-button task-secondary" onClick={() => setBrief(true)} disabled={sync.busy}>
              <Icon name="sparks" />Подготовить задание агенту</button>}
          <Link className="server-ask" to="/server/assistant"><Icon name="message" />Спросить ИИ</Link>
        </div>
      </div>
    </section>
    <SprintPanel recap={recap} onSource={setSource} />
    {brief && task && <BriefDialog task={task} close={() => setBrief(false)} />}
    {source && <SourceDialog source={source} close={() => setSource(undefined)} />}
    {decisionOpen && task && decision && <TaskDialog title="Решение команды" onClose={() => setDecisionOpen(false)}>
      <p className="task-dialog-summary">Подтвердил: {decision.author.name} · Утверждено командой</p>
      <h3>{decision.title}</h3>
      <p>{decision.description}</p>
      {decision.reason && <p>{decision.reason}.</p>}
      <p className="server-copy">{task.availableBecause}. Следующий шаг: {task.nextStep}.</p>
      <div className="task-dialog-actions">
        <Link className="task-button task-primary" to={taskLink(task.id)}>К задаче {task.id}</Link>
        {decision.document && <button className="task-button task-secondary"
          onClick={() => { setDecisionOpen(false); setSource(decision.document ?? undefined); }}>{decision.document.title}</button>}
      </div>
    </TaskDialog>}
  </div>;
}

function ReadButton({ recap, sync }: { recap: Recap; sync: Sync }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function mark() {
    if (saving || sync.busy) return;
    setSaving(true); setError('');
    try { await api.read(recap.project.id, recap.throughEventId); sync.refresh(); }
    catch (err) { setError(problem(err)); } finally { setSaving(false); }
  }
  return recap.briefing.unreadEventCount > 0 ? <>
    <button className="server-read" disabled={sync.busy || saving} onClick={() => void mark()}>
      <Icon name="check-check" />{saving ? 'Сохраняем…' : 'Отметить прочитанным'}</button>
    {error && <span role="alert">{error}</span>}
  </> : null;
}

function SprintPanel({ recap: { sprint, decision }, onSource }: { recap: Recap; onSource: (source: Source) => void }) {
  const doc = decision?.document;
  return <aside className="server-aside">
    <div><span className="server-eyebrow">{sprint ? 'Спринт ' + sprint.number : 'План команды'}</span>
      <h2>{sprint?.title || 'Нет активного спринта'}</h2></div>
    {!!sprint?.milestones.length && <ol className="milestones">{sprint.milestones.map((step, i) =>
      <li key={i} aria-current={step.state === 'current' ? 'step' : undefined}>
        <span className={'state ' + step.state}>{step.state === 'done' && <Icon name="check" />}</span>
        {step.title}<span className="sr-only">{({ done: 'выполнено', current: 'в работе', pending: 'впереди' })[step.state]}</span>
      </li>)}</ol>}
    {decision && <div className="server-record">
      <span className="server-eyebrow">{decision.status === 'confirmed' ? 'Решение команды' : 'Ещё не подтверждено'}</span>
      <h2>{decision.title}</h2><p>{decision.description}</p>
      {doc && <button className="task-source" onClick={() => onSource(doc)}><Icon name="document" />{doc.title}</button>}
    </div>}
    <Link to="/server/project" className="server-ask">Открыть проект <Icon name="arrow" /></Link>
  </aside>;
}

function ProjectView({ data: { recap, tasks }, sync }: { data: Snapshot; sync: Sync }) {
  const [source, setSource] = useState<Source>();
  return <>
    <h1>{recap.project.name}</h1><p className="server-lead">{recap.project.description}</p>
    <div className="server-columns"><section className="server-main">
      <div className="server-row"><h2>Непрочитанные изменения</h2><ReadButton recap={recap} sync={sync} /></div>
      {!recap.changes.length && <p>Новых событий нет.</p>}
      {recap.changes.map(change => <div className="server-event" key={change.id}>
        <time dateTime={change.createdAt}>{dateLabel(change.createdAt)}</time><span>{change.title}</span></div>)}
      <List tasks={tasks} all />
    </section><SprintPanel recap={recap} onSource={setSource} /></div>
    {source && <SourceDialog source={source} close={() => setSource(undefined)} />}
  </>;
}

function Team({ data }: { data: Snapshot }) {
  const team = useResource(data.recap.project.id + ':' + data.fetched.getTime(), s => api.team(data.recap.project.id, s));
  return <>
    <h1>Команда</h1><p className="server-lead">{data.recap.project.name}</p>
    <Loading {...team} />
    <div className="server-list">{team.data?.map(m => <div key={m.id}>
      <span className="server-initial">{m.name.slice(0, 1)}</span>
      <strong>{m.name}{m.id === identity && ' · это ты'}</strong><span>{m.role}</span>
      <span>Задач: {data.tasks.filter(t => t.assignee?.id === m.id).length}</span></div>)}</div>
  </>;
}
