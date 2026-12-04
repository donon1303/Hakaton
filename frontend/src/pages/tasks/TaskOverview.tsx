import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import type { Sprint, Task, TaskStatus } from '../../data/model';
import { statusLabels } from '../../data/taskService';
import type { TaskProgressStore } from '../../data/useTaskProgress';

const filters = [
  { id: 'all', label: 'Все задачи' },
  { id: 'in-progress', label: 'В работе' },
  { id: 'blocked', label: 'Заблокированы' },
  { id: 'done', label: 'Завершены' }
] as const;

export function TaskOverview({ sprint, tasks, recommendation, store }: {
  sprint?: Sprint; tasks: Task[]; recommendation?: Task; store: TaskProgressStore;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]['id']>('all');
  const visible = tasks.filter(task => {
    const status = store.get(task).status;
    return filter === 'all' || status === filter || (filter === 'in-progress' && status === 'in-review');
  });
  return <section className="tasks-view" aria-labelledby="tasks-title">
    <h1 id="tasks-title">Мои задачи</h1>
    <p className="tasks-subtitle">{sprint ? `Спринт ${sprint.number} · ${sprint.title}` : 'Спринт пока не создан'}</p>
    {recommendation && <section className="task-recommendation" aria-label="Рекомендация ИИ-тимлида">
      <div>
        <p className="recommendation-label"><Icon name="sparks" />Рекомендация ИИ-тимлида</p>
        <h2>{recommendation.title}</h2>
        <p className="tasks-subtitle">{recommendation.id} · {store.get(recommendation).status === 'available'
          ? 'Все зависимости выполнены. Можно приступать.' : 'Задача уже в работе. Можно продолжить.'}</p>
      </div>
      <Link className="task-button task-primary" to={`/tasks/${recommendation.id}`}>Открыть задачу <Icon name="arrow" /></Link>
    </section>}
    {!recommendation && <p className="task-message">Пока нет задачи, которую можно рекомендовать.</p>}
    {store.error && <p className="task-message" role="alert">{store.error}</p>}
    <div className="task-filters" role="group" aria-label="Фильтр задач">
      {filters.map(item => <button key={item.id} type="button" aria-pressed={filter === item.id}
        onClick={() => setFilter(item.id)}>{item.label}</button>)}
    </div>
    {!visible.length && <p className="task-message" role="status">{tasks.length
      ? 'В этой категории пока нет задач.' : sprint ? 'У тебя пока нет задач в этом спринте.' : 'У тебя пока нет задач в этом проекте.'}</p>}
    <ul className="task-list">
      {visible.map(task => <TaskRow key={task.id} task={task} status={store.get(task).status} />)}
    </ul>
  </section>;
}
function TaskRow({ task, status }: { task: Task; status: TaskStatus }) {
  return <li><Link className="task-row" to={`/tasks/${task.id}`}>
    <span className={`task-dot task-status--${status}`} aria-hidden="true" />
    <span className="task-number">{task.id}</span>
    <span>{task.title}</span>
    <span className={`task-row-status task-status--${status}`}>{statusLabels[status]}</span>
  </Link></li>;
}
