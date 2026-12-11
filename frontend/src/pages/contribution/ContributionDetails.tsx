import { Icon } from '../../components/Icon';
import { contributionMethods, contributionTypes, type Contribution, type ContributionMaterial } from '../../data/contributions';
import { mentorModes } from '../../data/taskService';

export const typeIcons = { task: 'code', artifact: 'layers', review: 'square-check' } as const;
export const typeLabels: Record<keyof typeof contributionTypes, string> = { task: 'Задача', artifact: 'Артефакт', review: 'Проверка' };
export const fullDate = new Intl.DateTimeFormat('ru', { dateStyle: 'long', timeStyle: 'short' });

export function Confirmation({ row }: { row: Contribution }) {
  return <span className="contribution-status" data-status={row.status}>
    {row.status === 'accepted' ? 'Подтверждено' : 'Приёмка отозвана'}
  </span>;
}

export function Materials({ title, materials, onOpen }: {
  title: string; materials: ContributionMaterial[]; onOpen: (source: ContributionMaterial) => void;
}) {
  return <div className="contribution-materials">
    <h4>{title}</h4>
    {materials.length ? <ul>{materials.map(source => <li key={source.id}>
      <button type="button" onClick={() => onOpen(source)}><Icon name="document" />{source.title}</button>
      {!source.body && <small>Источник недоступен</small>}
    </li>)}</ul> : <p>Материалы отсутствуют.</p>}
  </div>;
}

export function AcceptanceDetails({ row, portfolio, onOpen }: {
  row: Contribution; portfolio?: boolean; onOpen: (source: ContributionMaterial) => void;
}) {
  return <>
    {row.demo && <span className="contribution-tag">Демоданные</span>}
    <dl className="contribution-facts">
      {!portfolio && <div><dt>Проект</dt><dd>{row.project.name}</dd></div>}
      {portfolio && <>
        <div><dt>Роль</dt><dd>{row.project.role || 'Не указана'}</dd></div>
        <div><dt>Способ выполнения</dt><dd>{row.method ? contributionMethods[row.method] : 'Не подтверждён'}
          {row.mentorMode && <small>Режим наставничества: {mentorModes[row.mentorMode]}</small>}
        </dd></div>
        <div><dt>Использованные навыки</dt><dd>{row.skills?.length ? row.skills.join(', ') : 'Не подтверждены'}</dd></div>
      </>}
      <div><dt>Принятая версия</dt><dd>{row.version}</dd></div>
      <div><dt>Дата приёмки</dt><dd><time dateTime={row.acceptedAt}>{fullDate.format(new Date(row.acceptedAt))}</time></dd></div>
      <div><dt>Проверяющий</dt><dd>{row.reviewer ?? 'Не указан'}{row.localReview && <small>Локальная ручная приёмка</small>}</dd></div>
    </dl>
    <Materials title="Подтверждающие материалы" materials={row.materials} onOpen={onOpen} />
    {!portfolio && <>
      <div><h4>Влияние на проект</h4><p>{row.impact || 'Подтверждённое влияние не указано.'}</p></div>
      <Materials title="Связанные задачи, решения и документы" materials={row.related} onOpen={onOpen} />
      <div className="contribution-gratitude">
        <h4>Личная благодарность</h4>
        {row.gratitude ? <>
          <p>{row.gratitude.message}</p>
          <small>{row.gratitude.author} · {fullDate.format(new Date(row.gratitude.date))} · Видно только мне</small>
        </> : <p>Благодарностей пока нет.</p>}
      </div>
    </>}
  </>;
}
