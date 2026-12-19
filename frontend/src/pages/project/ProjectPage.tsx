import { useEffect, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import type { IconName } from '../../components/Icon';
import type { CouncilProposal } from '../../data/teamModel';
import type { WorkspaceData } from '../../data/model';
import { loadProjectPlan } from '../../data/projectPlan';
import type { MaterialKind, MaterialStatus, ProjectMaterial, ProjectPlan, ProjectStage } from '../../data/projectPlan';
import { projectMaterials, stageMaterials, stageRecommendation } from '../../data/projectService';
import type { TaskProgressStore } from '../../data/useTaskProgress';
import './project.css';

const tabs = [{ id: 'lifecycle', label: 'Жизненный цикл' }, { id: 'memory', label: 'Коллективная память' }] as const;
type Tab = (typeof tabs)[number]['id'];
const filters = [
  { id: 'all', label: 'Все материалы' }, { id: 'decision', label: 'Решения' },
  { id: 'document', label: 'Документы' }, { id: 'research', label: 'Исследования' }
] as const;
const kinds: Record<MaterialKind, { label: string; icon: IconName }> = {
  document: { label: 'Документ', icon: 'document' },
  decision: { label: 'Решение', icon: 'square-check' },
  research: { label: 'Исследование', icon: 'search' }
};
const stageLabels = { pending: 'Не начата', active: 'В работе', done: 'Завершена', revisit: 'Требует пересмотра' };
const statuses: Record<MaterialStatus, { label: string; tone: string }> = {
  confirmed: { label: 'Подтверждено', tone: 'done' },
  review: { label: 'На рассмотрении', tone: 'in-review' },
  draft: { label: 'Черновик', tone: 'planned' },
  missing: { label: 'Не подготовлен', tone: 'planned' },
  proposal: { label: 'Предложение', tone: 'available' },
  'demo-accepted': { label: 'Подтверждено в демо', tone: 'available' },
  rejected: { label: 'Отклонено', tone: 'blocked' }
};

type PlanState = { state: 'loading' | 'error' } | { state: 'ready'; data: ProjectPlan };

export function ProjectPage({ data, proposals, store }: {
  data: WorkspaceData; proposals: CouncilProposal[]; store: TaskProgressStore;
}) {
  const [query, setQuery] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [catalog, setCatalog] = useState<PlanState>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<(typeof filters)[number]['id']>('all');
  const tab: Tab = query.get('tab') === 'memory' ? 'memory' : 'lifecycle';
  const plan = catalog.state === 'ready' ? catalog.data : undefined;
  const stage = plan?.stages.find(item => item.id === query.get('stage'))
    ?? plan?.stages.find(item => item.id === plan.currentStage);
  const memory = plan ? projectMaterials(data, plan, proposals, store.get) : [];
  const materials = stage ? stageMaterials(stage, data, memory) : [];
  const materialId = query.get('material');
  const selected = memory.find(item => item.id === materialId);

  useEffect(() => {
    let current = true;
    loadProjectPlan(data.onboarding).then(data => {
      if (current) setCatalog({ state: 'ready', data });
    }, () => {
      if (current) setCatalog({ state: 'error' });
    });
    return () => { current = false; };
  }, [attempt, data.onboarding]);

  function setView(key: 'tab' | 'stage', value: string) {
    const next = new URLSearchParams(query);
    next.set(key, value);
    next.delete('material');
    setQuery(next, { preventScrollReset: true });
  }
  function openMaterial(id: string) {
    if (id === materialId) return;
    const next = new URLSearchParams(query);
    next.set('material', id);
    setQuery(next, { state: { previousMaterial: Boolean(selected) }, preventScrollReset: true });
  }
  function closeMaterial() {
    const next = new URLSearchParams(query);
    next.delete('material');
    setQuery(next, { replace: true, preventScrollReset: true });
  }
  function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'lifecycle' : event.key === 'End' ? 'memory' : tab === 'memory' ? 'lifecycle' : 'memory';
    setView('tab', next);
    document.getElementById('project-tab-' + next)?.focus();
  }

  const term = search.trim().toLocaleLowerCase('ru');
  const matches = memory.filter(item => (filter === 'all' || item.kind === filter)
    && [item.title, item.description, item.author, item.body].some(value => value?.toLocaleLowerCase('ru').includes(term)));

  const recorded = matches.filter(item => item.kind === 'decision' && item.status === 'confirmed');
  const other = matches.filter(item => !recorded.includes(item));

  const viewer = selected && plan && <MaterialViewer key={selected.id} material={selected} plan={plan}
    data={data} all={memory} returnSearch={location.search} onOpen={openMaterial} onClose={closeMaterial}
    backLabel={tab === 'lifecycle' ? 'Материалы этапа' : 'Все материалы памяти'}
    onPrevious={location.state?.previousMaterial ? () => navigate(-1) : undefined} />;

  return <section className="project-view" aria-labelledby="project-title">
    <h1 id="project-title">{data.project.name}</h1>
    <div className="project-tabs task-filters" role="tablist" aria-label="Разделы проекта">
      {tabs.map(item => <button key={item.id} type="button" role="tab" id={'project-tab-' + item.id}
        aria-selected={tab === item.id} aria-controls={'project-panel-' + item.id} tabIndex={tab === item.id ? 0 : -1}
        onClick={() => { if (tab !== item.id) setView('tab', item.id); }} onKeyDown={moveTab}>{item.label}</button>)}
    </div>

    {tabs.map(item => <div key={item.id} className="project-panel" role="tabpanel" id={'project-panel-' + item.id}
      aria-labelledby={'project-tab-' + item.id} hidden={item.id !== tab}>
      {item.id === tab && <>
        {catalog.state === 'loading' && <p className="project-empty" role="status">Загружаем данные проекта…</p>}
        {catalog.state === 'error' && <div className="project-empty">
          <p role="alert">Не удалось загрузить данные проекта.</p>
          <button type="button" className="task-button task-secondary" onClick={() => {
            setCatalog({ state: 'loading' });
            setAttempt(value => value + 1);
          }}>Повторить</button>
        </div>}
        {plan && tab === 'lifecycle' && (stage ? <div className="project-lifecycle">
          <div className="project-stage-nav project-scroll" role="region" aria-label="Выбор стадии" tabIndex={0}>
            <ol className="project-stages" aria-label="Стадии проекта">
              {plan.stages.map(candidate => <li key={candidate.id}>
                <button type="button" className="project-stage" data-status={candidate.status} title={stageLabels[candidate.status]}
                  aria-pressed={candidate.id === stage.id} aria-current={candidate.id === plan.currentStage ? 'step' : undefined}
                  onClick={() => setView('stage', candidate.id)}>
                  <span className="project-stage-mark" aria-hidden="true">
                    {candidate.status === 'done' && <Icon name="check" />}
                  </span>
                  <span><strong>{candidate.title}</strong><span className="project-stage-subtitle">{candidate.subtitle}</span>
                    <span className="sr-only"> — {stageLabels[candidate.status]}</span></span>
                </button>
              </li>)}
            </ol>
            {data.demo && <p className="project-demo-note">Демонстрационные данные</p>}
          </div>
          {viewer ?? <StageDetails key={stage.id} stage={stage} current={stage.id === plan.currentStage} materials={materials}
            recommendation={stageRecommendation(stage, data, store.get)} onOpen={openMaterial} />}
        </div> : <p className="project-empty">В проекте пока нет стадий.</p>)}
        {plan && tab === 'memory' && <div className="project-memory-layout" data-viewing={Boolean(viewer)}>
          <section className="project-memory" aria-labelledby="project-memory-title">
          <div className="project-memory-heading">
            <h2 id="project-memory-title">Память команды</h2>
            <label className="project-search"><Icon name="search" /><span className="sr-only">Найти в памяти</span>
              <input type="search" placeholder="Найти в памяти..." value={search} onChange={event => setSearch(event.target.value)} />
            </label>
          </div>
          <div className="project-filters task-filters" role="group" aria-label="Фильтры материалов">
            {filters.map(option => <button key={option.id} type="button" aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}>{option.label}</button>)}
          </div>
          {data.demo && <p className="project-demo-note">Демонстрационные данные</p>}
          {store.error && <p className="project-empty" role="status">{store.error}</p>}
          {matches.length ? <div className="project-memory-list project-scroll" role="region" aria-label="Материалы памяти" tabIndex={0}>
            {recorded.length > 0 && <section className="project-confirmed" aria-labelledby="recorded-decisions-title">
              <h3 id="recorded-decisions-title">Подтверждённые решения</h3>
              <MaterialList items={recorded} onOpen={openMaterial} selectedId={selected?.id} detailed
                taskLink={item => {
                  const task = data.tasks.find(t => item.taskIds?.includes(t.id));
                  return task && <Link className="project-task-reference" to={'/tasks/' + encodeURIComponent(task.id)}
                    aria-label={'Открыть ' + task.id} state={{ projectMaterialSearch: location.search }}>{task.id}</Link>;
                }} />
            </section>}
            {other.length > 0 && <section aria-label="Другие материалы">
              {recorded.length > 0 && <h3 className="project-other-title">Другие материалы</h3>}
              <MaterialList items={other} onOpen={openMaterial} selectedId={selected?.id} detailed />
            </section>}
          </div>
            : <p className="project-empty" role="status">{memory.length ? 'По этим условиям ничего не найдено.' : 'В памяти проекта пока нет материалов.'}</p>}
          </section>
          <div className="project-memory-preview" inert={!viewer}>{viewer}</div>
        </div>}
      </>}
    </div>)}
    {plan && materialId && !selected && <p className="project-empty" role="status">Материал недоступен в этом проекте.</p>}
  </section>;
}

function StageDetails({ stage, current, materials, recommendation, onOpen }: {
  stage: ProjectStage; current: boolean; materials: ProjectMaterial[]; recommendation?: string; onOpen: (id: string) => void;
}) {
  return <section className="project-stage-detail project-scroll" aria-labelledby="project-stage-title" tabIndex={0}>
    <p className="project-stage-label">{current ? 'Текущая стадия проекта' : stageLabels[stage.status]}</p>
    <h2 id="project-stage-title">{stage.detailTitle}</h2>
    <div className="project-goal">
      <p>{stage.goal}</p>
      {stage.description && <p>{stage.description}</p>}
    </div>
    <h3>Материалы этапа</h3>
    {materials.length ? <MaterialList items={materials} onOpen={onOpen} />
      : <p className="project-empty">Для этой стадии пока нет подготовленных материалов.</p>}
    {recommendation && <div className="project-recommendation">
      <h3><Icon name="sparks" />Рекомендация ИИ-тимлида</h3>
      <p>{recommendation}</p>
    </div>}
  </section>;
}

function MaterialList({ items, onOpen, selectedId, detailed = false, taskLink }: {
  items: ProjectMaterial[]; onOpen: (id: string) => void; selectedId?: string; detailed?: boolean;
  taskLink?: (item: ProjectMaterial) => ReactNode;
}) {
  return <ul className={'project-materials' + (detailed ? ' project-materials-detailed' : '')}>
    {items.map(item => <li key={item.id} className={detailed ? 'project-material-entry' : undefined}>
      <button type="button" className="project-material" aria-current={item.id === selectedId ? true : undefined} onClick={() => onOpen(item.id)}>
        <Icon name={detailed ? kinds[item.kind].icon : 'document'} />
        <span className="project-material-text"><strong>{item.title}</strong>
          {detailed && <small>{kinds[item.kind].label}{item.author && ' · ' + item.author}</small>}
          {!detailed && item.status === 'missing' && <small>Материал не подготовлен</small>}
        </span>
        <Icon name="external" />
      </button>
      {detailed && <div className="project-material-trailing">{taskLink?.(item)}<MaterialState item={item} /></div>}
    </li>)}
  </ul>;
}

function MaterialState({ item }: { item: ProjectMaterial }) {
  const { label, tone } = statuses[item.status];
  return <span className={'project-material-state task-status--' + tone}>
    {item.status === 'confirmed' && item.kind === 'document' ? 'Подтверждён' : label}
  </span>;
}

function MaterialViewer({ material, plan, data, all, returnSearch, onOpen, onClose, backLabel, onPrevious }: {
  material: ProjectMaterial; plan: ProjectPlan; data: WorkspaceData; all: ProjectMaterial[];
  returnSearch: string; backLabel: string; onPrevious?: () => void; onOpen: (id: string) => void; onClose: () => void;
}) {
  const stage = plan.stages.find(item => item.id === material.stage);
  const source = all.find(item => item.id === material.sourceId);
  const relatedMaterials = all.filter(item => item.id !== material.id && material.relatedMaterialIds?.includes(item.id));
  const decisions = all.filter(item => material.decisionIds?.includes(item.id));
  const tasks = data.tasks.filter(task => material.taskIds?.includes(task.id));
  return <section className="project-stage-detail project-material-viewer project-scroll" aria-labelledby="project-material-title" tabIndex={0}>
    <div className="project-viewer-actions">
      <button type="button" className="task-back" onClick={onClose}><Icon name="arrow" />{backLabel}</button>
      {onPrevious && <button type="button" className="task-back" onClick={onPrevious}>Предыдущий материал</button>}
    </div>
    <h2 id="project-material-title">{material.title}</h2>
    <ul className="project-material-meta" aria-label="Сведения о материале">
      <li><MaterialState item={material} /></li>
      {material.author && <li>{material.author}</li>}
      <li>{kinds[material.kind].label}</li>
    </ul>
    <div className="project-material-content">
      <h3>{material.kind === 'decision' ? 'Содержание решения' : 'Содержание'}</h3>
      <p className="project-material-body">{material.body || 'Материал ещё не подготовлен.'}</p>
      {material.description && <p>{material.description}</p>}
      {material.id.startsWith('proposal-') && <p className="project-viewer-note">Статус демопредложения обновляется из диалога с ИИ-тимлидом.</p>}
    </div>
    {source ? <div className="project-material-links"><h3>Источник</h3>
      <button type="button" className="task-source" onClick={() => onOpen(source.id)}>{source.title} <Icon name="external" /></button>
    </div> : material.status !== 'confirmed' && relatedMaterials.length === 0 && <p className="project-viewer-note">Подтверждённый источник пока не указан.</p>}
    {relatedMaterials.length > 0 && <div className="project-material-links"><h3>Связанные материалы</h3>
      {relatedMaterials.map(item => <button key={item.id} type="button" className="task-source"
        onClick={() => onOpen(item.id)}>{item.title} <Icon name="external" /></button>)}
    </div>}
    {decisions.length > 0 && <div className="project-material-links"><h3>Связанные решения</h3>
      {decisions.map(item => <button key={item.id} type="button" className="task-source" onClick={() => onOpen(item.id)}>{item.title}</button>)}
    </div>}
    {tasks.length > 0 && <div className="project-material-links"><h3>Связанные задачи</h3>
      {tasks.map(task => <Link key={task.id} className="task-source" to={'/tasks/' + encodeURIComponent(task.id)}
        state={{ projectMaterialSearch: returnSearch }}>{task.id} · {task.title} <Icon name="external" /></Link>)}
    </div>}
    <p className="project-viewer-note project-viewer-footer">{data.demo ? 'Демонстрационный материал' : 'Материал проекта'}{stage && ' · ' + stage.title}</p>
  </section>;
}
