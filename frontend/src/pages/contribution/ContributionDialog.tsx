import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../../components/Icon';
import { contributionTypes, localContributionHistory, type Contribution, type ContributionType } from '../../data/contributions';
import { useContributionPortfolio, type PortfolioCase } from '../../data/contributionPortfolio';
import { demoContributions } from '../../data/demoContributions';
import type { WorkspaceData } from '../../data/model';
import { TaskDialog } from '../tasks/TaskDialogs';
import { SettingsSelect } from '../preferences/SettingsSelect';
import { AcceptanceDetails, Confirmation, fullDate, typeIcons, typeLabels } from './ContributionDetails';
import './contribution.css';

type Tab = 'history' | 'portfolio';
type Filters = { project: string; type: string; role: string; query: string; hidden: boolean };
type TabView = { filters: Filters; selected?: string; listTop: number; detailTop: number };
type View = { tab: Tab; history: TabView; portfolio: TabView };
type Editor =
  | { kind: 'description'; id: string; text: string; original?: string }
  | { kind: 'case'; projectId: string; text: string; ids: string[] };
const tabs = { history: 'История', portfolio: 'Портфолио' } as const;
const blankTab = (): TabView => ({ filters: { project: '', type: '', role: '', query: '', hidden: false }, listTop: 0, detailTop: 0 });
const dayLabel = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
const timeLabel = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });

function initialView(key: string): View {
  const fallback: View = { tab: 'history', history: blankTab(), portfolio: blankTab() };
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as View | null;
    if (saved && (saved.tab === 'history' || saved.tab === 'portfolio') && saved.history?.filters && saved.portfolio?.filters) return saved;
  } catch { /* Session storage is only used for transient navigation state. */ }
  return fallback;
}
const plural = new Intl.PluralRules('ru');
function workCount(count: number) {
  const form = plural.select(count);
  return count + (form === 'one' ? ' работа' : form === 'few' ? ' работы' : ' работ');
}

function Filter({ label, value, options, change }: {
  label: string; value: string; options: { value: string; label: string }[]; change: (value: string) => void;
}) {
  const id = useId();
  return <div className="contribution-filter">
    <span className="sr-only" id={id}>{label}</span>
    <SettingsSelect label={id} value={value} options={options} onChange={change} />
  </div>;
}

export function ContributionDialog({ ownerId, guest, scopes, onClose }: {
  ownerId: string; guest: boolean; scopes: readonly WorkspaceData[]; onClose: () => void;
}) {
  const key = 'ai-teamlead.contribution.view:' + (guest ? 'demo:' : 'profile:') + encodeURIComponent(ownerId);
  const [view, setView] = useState(() => initialView(key));
  const scrollState = useRef({ history: { listTop: view.history.listTop, detailTop: view.history.detailTop },
    portfolio: { listTop: view.portfolio.listTop, detailTop: view.portfolio.detailTop } });
  const list = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const tabButtons = useRef<Partial<Record<Tab, HTMLButtonElement>>>({});
  const tabId = useId();
  const panelId = useId();
  const [revision, setRevision] = useState(0);
  const [openSource, setOpenSource] = useState<{ workId: string; sourceId: string }>();
  const [editor, setEditor] = useState<Editor>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [viewCase, setViewCase] = useState<PortfolioCase>();
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const portfolio = useContributionPortfolio(ownerId, guest);
  const snapshot = localContributionHistory.read(ownerId, scopes);
  const history = [...snapshot.rows, ...(guest ? demoContributions(ownerId) : [])]
    .sort((a, b) => Date.parse(b.acceptedAt) - Date.parse(a.acceptedAt));
  const confirmed = history.filter(row => row.status === 'accepted');
  const sourceWork = history.find(row => row.id === openSource?.workId);
  const material = sourceWork && [...sourceWork.materials, ...sourceWork.related].find(source => source.id === openSource?.sourceId);
  const caseAvailable = viewCase && history.some(row => row.project.id === viewCase.projectId);
  const caseWorks = caseAvailable ? confirmed.filter(row => row.project.id === viewCase.projectId &&
    viewCase.workIds.includes(row.id) && !portfolio.works[row.id]?.hidden) : [];
  const tab = view.tab;
  const { filters, selected } = view[tab];
  const projectOptions = [...new Map((tab === 'history' ? history : confirmed).map(row => [row.project.id, row.project.name]))]
    .map(([value, label]) => ({ value, label }));
  const roleOptions = [...new Set(confirmed.flatMap(row => row.project.role ? [row.project.role] : []))]
    .map(role => ({ value: role, label: role }));
  const roleFilter = tab === 'portfolio' && roleOptions.some(option => option.value === filters.role) ? filters.role : '';
  const projectFilter = projectOptions.some(option => option.value === filters.project) ? filters.project : '';
  const needle = filters.query.trim().toLocaleLowerCase('ru');
  const matched = (tab === 'history' ? history : confirmed).filter(row => {
    const description = tab === 'portfolio' ? portfolio.works[row.id]?.description : undefined;
    const text = [row.title, row.description, row.project.name, row.project.role, row.project.description, row.taskId, description]
      .filter(Boolean).join(' ').toLocaleLowerCase('ru');
    return (!projectFilter || row.project.id === projectFilter) && (!filters.type || row.type === filters.type) &&
      (!roleFilter || row.project.role === roleFilter) && (!needle || text.includes(needle));
  });
  const days = new Map<string, Contribution[]>();
  for (const row of matched) {
    const day = dayLabel.format(new Date(row.acceptedAt));
    const items = days.get(day) ?? [];
    items.push(row);
    days.set(day, items);
  }

  const groups = [...new Map(matched.map(row => [row.project.id, row.project])).values()];
  const selectedRow = matched.find(row => row.id === selected) ?? matched[0];
  const selectedProject = groups.find(project => project.id === selected) ?? groups[0];
  const selectedId = tab === 'history' ? selectedRow?.id : selectedProject?.id;
  const projectWorks = confirmed.filter(row => row.project.id === selectedProject?.id);
  const visibleWorks = matched.filter(row => row.project.id === selectedProject?.id && (filters.hidden || !portfolio.works[row.id]?.hidden));
  const caseCandidates = confirmed.filter(row => row.project.id === (editor?.kind === 'case' ? editor.projectId : selectedProject?.id) &&
    !portfolio.works[row.id]?.hidden);
  const hasMatches = tab === 'history' ? matched.length > 0 : groups.length > 0;
  const hasRecords = tab === 'history' ? history.length > 0 : confirmed.length > 0;
  const dirty = editor?.kind === 'description' ? editor.text !== (editor.original ?? '')
    : Boolean(editor && (editor.text || editor.ids.length));
  const dirtyDescription = editor?.kind === 'description' && dirty;

  useEffect(() => {
    if (!dirtyDescription) return;
    function confirmUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', confirmUnload);
    return () => window.removeEventListener('beforeunload', confirmUnload);
  }, [dirtyDescription]);

  function persist(next: View) {
    const state = scrollState.current;
    try { sessionStorage.setItem(key, JSON.stringify({ ...next,
      history: { ...next.history, ...state.history },
      portfolio: { ...next.portfolio, ...state.portfolio } })); }
    catch { /* Closing and tab navigation still work. */ }
  }
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  useLayoutEffect(() => {
    const restoreScroll = () => {
      if (list.current) list.current.scrollTop = scrollState.current[tab].listTop;
      if (details.current) details.current.scrollTop = scrollState.current[tab].detailTop;
    };
    if (list.current?.closest('dialog')?.open) {
      restoreScroll();
      return;
    }
    const frame = requestAnimationFrame(restoreScroll);
    return () => cancelAnimationFrame(frame);
  }, [tab, selectedId, filters, revision]);

  function selectTab(next: Tab) {
    if (next === tab) return;
    persist({ ...view, tab: next });
    setView({ ...view, tab: next });
    setError('');
  }
  function changeFilter<K extends keyof Filters>(name: K, value: Filters[K]) {
    scrollState.current[tab] = { listTop: 0, detailTop: 0 };
    setView({ ...view, [tab]: { ...view[tab], filters: { ...filters, [name]: value } } });
  }
  function choose(id: string) {
    scrollState.current[tab].detailTop = 0;
    setView({ ...view, [tab]: { ...view[tab], selected: id } });
  }
  function close() { persist(view); onClose(); }
  function closeEditor() {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else setEditor(undefined);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor || saving) return;
    setSaving(true);
    let message: string;
    if (editor.kind === 'description') {
      message = confirmed.some(row => row.id === editor.id)
        ? await portfolio.describe(editor.id, editor.text.trim(), editor.original)
        : 'Приёмка работы больше не подтверждена.';
    } else {
      const avail = new Set(caseCandidates.map(row => row.id));
      message = editor.ids.every(id => avail.has(id))
        ? await portfolio.createCase(editor.projectId, editor.text, editor.ids)
        : 'Одна из работ больше не доступна для кейса.';
    }
    setSaving(false);
    if (message) setFormError(message);
    else { setEditor(undefined); setFormError(''); }
  }

  return <TaskDialog title="Мой вклад" className="contribution-dialog" onClose={close}>
    <div className="contribution-tabs" role="tablist" aria-label="Вклад">
      {(Object.keys(tabs) as Tab[]).map(item => <button key={item}
        ref={button => { if (button) tabButtons.current[item] = button; }}
        id={tabId + item} role="tab" type="button" aria-selected={tab === item} aria-controls={panelId} tabIndex={tab === item ? 0 : -1}
        onClick={() => selectTab(item)} onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 'history' : event.key === 'End' ? 'portfolio' : item === 'history' ? 'portfolio' : 'history';
          selectTab(next); tabButtons.current[next]?.focus();
        }}>{tabs[item]}</button>)}
    </div>

    <div className="contribution-panel" role="tabpanel" id={panelId} aria-labelledby={tabId + tab}>
      <div className="contribution-toolbar">
        <Filter label="Проект" value={projectFilter} change={value => changeFilter('project', value)}
          options={[{ value: '', label: 'Все проекты' }, ...projectOptions]} />
        {tab === 'portfolio' && <Filter label="Роль" value={roleFilter} change={value => changeFilter('role', value)}
          options={[{ value: '', label: 'Все роли' }, ...roleOptions]} />}
        <Filter label="Тип вклада" value={filters.type} change={value => changeFilter('type', value)}
          options={[{ value: '', label: 'Все типы' }, ...Object.entries(contributionTypes).map(([value, label]) => ({ value, label }))]} />
        <label className="contribution-search"><Icon name="search" />
          <input type="search" aria-label={tab === 'history' ? 'Поиск по истории' : 'Поиск в портфолио'}
            placeholder={tab === 'history' ? 'Поиск по моему вкладу…' : 'Поиск в портфолио…'}
            value={filters.query} onChange={event => changeFilter('query', event.target.value)} />
        </label>
        {tab === 'portfolio' && <label className="contribution-hidden-control">
          <input type="checkbox" checked={filters.hidden} onChange={event => changeFilter('hidden', event.target.checked)} />Показать скрытые
        </label>}
      </div>
      {(snapshot.hasError || portfolio.hasError) && <p className="contribution-error" role="alert">
        Часть данных не загрузилась. Исходные записи сохранены.
      </p>}
      {error && <p className="contribution-error" role="alert">{error}</p>}

      {!hasMatches ? <div className="contribution-empty">
        <Icon name={hasRecords ? 'search' : 'layers'} />
        <h3>{hasRecords ? 'По запросу ничего не найдено' : tab === 'history' ? 'История пока пуста' : 'Портфолио пока пусто'}</h3>
        <p>{hasRecords ? 'Измени запрос или фильтры.' : 'Здесь появятся результаты после подтверждения приёмки.'}</p>
      </div> : <div className="contribution-columns" data-tab={tab}>
        <div ref={list} className="contribution-list" role="region" aria-label={tab === 'history' ? 'Хронология вклада' : 'Проекты портфолио'}
          tabIndex={0} onScroll={event => { scrollState.current[tab].listTop = event.currentTarget.scrollTop; }}>
          {tab === 'history' ? [...days].map(([day, entries]) => <section key={day} className="contribution-day">
            <h3>{day}</h3>
            <ul>{entries.map(row => <li key={row.id}>
              <button type="button" className="contribution-row" aria-pressed={row.id === selectedId} onClick={() => choose(row.id)}>
                <span className="contribution-row-icon"><Icon name={typeIcons[row.type]} /></span>
                <span className="contribution-row-copy"><strong>{row.taskId && row.taskId + ' — '}{row.title}</strong>
                  <small>{row.project.name} · {typeLabels[row.type]}{row.demo ? ' · Демо' : ''}</small></span>
                <span className="contribution-row-aside"><Confirmation row={row} />
                  <time dateTime={row.acceptedAt}>{timeLabel.format(new Date(row.acceptedAt))}</time></span>
              </button>
            </li>)}</ul>
          </section>) : <ul className="contribution-projects">{groups.map(project => <li key={project.id}>
            <button type="button" className="contribution-row contribution-project" aria-pressed={project.id === selectedId} onClick={() => choose(project.id)}>
              {project.preview ? <img className="contribution-preview" src={project.preview.src} alt={project.preview.alt} /> : <Icon name="folder" />}
              <span className="contribution-row-copy"><strong>{project.name}</strong>
                <small>{[project.role, workCount(confirmed.filter(row => row.project.id === project.id).length)].filter(Boolean).join(' · ')}</small>
                {project.description && <span>{project.description}</span>}
              </span>
            </button>
          </li>)}</ul>}
        </div>
        <div ref={details} className="contribution-detail" role="region" aria-label={tab === 'history' ? 'Подробности работы' : 'Работы проекта'}
          tabIndex={0} onScroll={event => { scrollState.current[tab].detailTop = event.currentTarget.scrollTop; }}>
          {tab === 'history' && selectedRow && <article className="contribution-history-detail">
            <h3>{selectedRow.title}</h3>
            <div className="contribution-badges"><Confirmation row={selectedRow} /><span className="contribution-tag">{typeLabels[selectedRow.type]}</span></div>
            <p>{selectedRow.description || 'Описание работы не указано.'}</p>
            <AcceptanceDetails row={selectedRow} onOpen={source => setOpenSource({ workId: selectedRow.id, sourceId: source.id })} />
          </article>}
          {tab === 'portfolio' && selectedProject && <>
            <h3>{selectedProject.name}</h3>
            <div className="contribution-badges">{selectedProject.role && <span className="contribution-tag">{selectedProject.role}</span>}
              <span className="contribution-tag">{workCount(projectWorks.length)}</span></div>
            {selectedProject.description && <p>{selectedProject.description}</p>}
            <div className="contribution-section-title">
              <h4>Мой вклад</h4>
              {caseCandidates.length >= 2 && <button type="button" className="task-button task-secondary" onClick={() => {
                setFormError(''); setEditor({ kind: 'case', projectId: selectedProject.id, text: '', ids: [] });
              }}>Создать кейс</button>}
            </div>
            {portfolio.cases.some(item => item.projectId === selectedProject.id) && <div className="contribution-cases" aria-label="Кейсы проекта">
              {portfolio.cases.filter(item => item.projectId === selectedProject.id).map(item => <button key={item.id}
                className="task-button task-secondary" type="button" onClick={() => setViewCase(item)}><Icon name="layers" />{item.title}</button>)}
            </div>}
            {!visibleWorks.length && <p>Здесь остались скрытые работы. Включи «Показать скрытые», чтобы восстановить их.</p>}
            {visibleWorks.map(row => {
              const work = portfolio.works[row.id];
              return <article key={row.id} className="contribution-work">
                <div className="contribution-section-title"><h4>{row.title}</h4>
                  {work?.hidden && <span className="contribution-tag">Скрыто</span>}</div>
                <div><h4>Личный вклад</h4><p>{work?.description || row.description || 'Описание работы не указано.'}</p></div>
                <div><h4>Результат</h4><p>{row.outcome || (row.materials.length ? 'См. подтверждающие материалы.' : 'Подробности результата не указаны.')}</p></div>
                <AcceptanceDetails row={row} portfolio onOpen={source => setOpenSource({ workId: row.id, sourceId: source.id })} />
                <div className="contribution-actions">
                  <button type="button" className="task-button task-secondary" onClick={() => {
                    setFormError(''); setEditor({ kind: 'description', id: row.id, text: work?.description ?? '', original: work?.description });
                  }}>Редактировать описание</button>
                  <button type="button" className="task-button task-secondary" onClick={async () =>
                    setError(await portfolio.hide(row.id, !work?.hidden, work?.hidden))}>{work?.hidden ? 'Восстановить' : 'Скрыть работу'}</button>
                </div>
              </article>;
            })}
          </>}
        </div>
      </div>}
    </div>

    <footer className="contribution-footer">
      <span>{guest ? 'Демонстрационные данные' : 'Личные данные этого профиля'}</span>
      <span><Icon name="lock" />Видно только мне</span>
    </footer>

    {editor && <TaskDialog title={editor.kind === 'case' ? 'Новый кейс' : 'Профессиональное описание'}
      className="contribution-child" onClose={closeEditor}>
      <form onSubmit={submit}>
        <label className="task-field">{editor.kind === 'case' ? 'Название кейса' : 'Описание для портфолио'}
          {editor.kind === 'case' ? <input autoFocus value={editor.text} onChange={event => setEditor({ ...editor, text: event.target.value })} />
            : <textarea autoFocus rows={5} value={editor.text} placeholder="Опиши свою роль и вклад"
              onChange={event => setEditor({ ...editor, text: event.target.value })} />}
        </label>
        {editor.kind === 'case' && <fieldset className="contribution-case-fields"><legend>Подтверждённые работы проекта</legend>
          {caseCandidates.map(row => <label key={row.id}><input type="checkbox" checked={editor.ids.includes(row.id)}
            onChange={event => setEditor({ ...editor, ids: event.target.checked
              ? [...editor.ids, row.id] : editor.ids.filter(id => id !== row.id) })} />{row.title}</label>)}
        </fieldset>}
        {formError && <p className="contribution-error" role="alert">{formError}</p>}
        <div className="task-dialog-actions contribution-actions">
          <button className="task-button task-secondary" type="button" onClick={closeEditor}>Отмена</button>
          <button className="task-button task-primary" type="submit" disabled={saving}>Сохранить</button>
        </div>
      </form>
      {confirmDiscard && <TaskDialog title="Отказаться от изменений?" onClose={() => setConfirmDiscard(false)}>
        <p className="task-dialog-summary">Несохранённые правки будут потеряны.</p>
        <div className="task-dialog-actions">
          <button className="task-button task-secondary" type="button" onClick={() => setConfirmDiscard(false)}>Продолжить редактирование</button>
          <button className="task-button task-primary" type="button" onClick={() => { setConfirmDiscard(false); setEditor(undefined); }}>Не сохранять</button>
        </div>
      </TaskDialog>}
    </TaskDialog>}
    {viewCase && <TaskDialog title={caseAvailable ? viewCase.title : 'Кейс недоступен'} className="contribution-child" onClose={() => setViewCase(undefined)}>
      {caseWorks.length ? <ul className="contribution-case-summary">{caseWorks.map(item => <li key={item.id}>
        <strong>{item.title}</strong>
        <p>{portfolio.works[item.id]?.description || item.description}</p><small>{fullDate.format(new Date(item.acceptedAt))}</small>
      </li>)}</ul> : <p>В кейсе нет доступных подтверждённых работ.</p>}
    </TaskDialog>}
    {openSource && <TaskDialog title={material?.title ?? 'Источник недоступен'} onClose={() => setOpenSource(undefined)}>
      <p className="contribution-source-body">{material?.body || 'Источник недоступен.'}</p>
    </TaskDialog>}
  </TaskDialog>;
}
