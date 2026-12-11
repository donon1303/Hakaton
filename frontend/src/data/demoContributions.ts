import type { Contribution, ContributionProject } from './contributions';

const projects: ContributionProject[] = [
  { id: 'trainer', name: 'AI-native PDLC тренер', role: 'Frontend-разработчик', description: 'Приложение для работы студенческой команды и наставничества.' },
  { id: 'portfolio-demo-campus', name: 'Навигатор кампуса', role: 'Дизайнер', description: 'Учебный проект для поиска корпусов и аудиторий.' },
  { id: 'portfolio-demo-lab', name: 'Лаборатория данных', role: 'Тестировщик', description: 'Учебный стенд для подготовки наборов данных.' }
];

export function demoContributions(ownerId: string): Contribution[] {
  const base = {
    ownerId, version: 1, reviewer: 'Михаил · демо', materials: [], related: [], demo: true, status: 'accepted'
  } as const;
  const rows: Pick<Contribution, 'id' | 'title' | 'type' | 'project' | 'description' | 'outcome' | 'acceptedAt'>[] = [
    { id: 'demo-ui-states', title: 'Состояния списка проектов', type: 'task', project: projects[0],
      description: 'Подготовил состояния загрузки, пустого списка и ошибки.', outcome: 'В интерфейсе появились три состояния с понятными действиями.', acceptedAt: '2026-12-11T07:37:00Z' },
    { id: 'demo-api-checklist', title: 'Чек-лист проверки API', type: 'artifact', project: projects[0],
      description: 'Описал проверки успешного ответа, ошибки и пустого списка.', outcome: 'Команда получила чек-лист для ручной проверки интеграции.', acceptedAt: '2026-12-11T05:21:00Z' },
    { id: 'demo-campus-map', title: 'Маршрут к аудитории', type: 'artifact', project: projects[1],
      description: 'Вместе с командой проверил шаги поиска корпуса и аудитории.', outcome: 'В макете уточнили порядок выбора корпуса и аудитории.', acceptedAt: '2026-12-10T13:46:00Z' },
    { id: 'demo-lab-review', title: 'Проверка импорта данных', type: 'review', project: projects[2],
      description: 'Проверил чужую реализацию импорта с пропусками в таблице.', outcome: 'Задокументировано поведение импорта при пустых ячейках.', acceptedAt: '2026-12-08T11:20:00Z' },
    { id: 'demo-campus-archived', title: 'Первый макет карты корпусов', type: 'artifact', project: projects[1],
      description: 'Подготовил черновую схему маршрута. Приёмка отозвана после изменения схемы кампуса.', acceptedAt: '2026-12-07T08:35:00Z' },
    { id: 'demo-lab-fixture', title: 'Тестовая таблица для импорта', type: 'artifact', project: projects[2],
      description: 'Сформулировал требования к тестовым строкам и сверил с ними таблицу, подготовленную агентом.',
      outcome: 'Для проверки импорта принята таблица с пустыми полями и дубликатами.', acceptedAt: '2026-12-06T09:10:00Z' }
  ];
  return rows.map((row, index) => ({
    ...base, ...row, materials: [], related: [],
    ...(index === 0 ? { method: 'independent', skills: ['React', 'TypeScript'], impact: 'Команда смогла проверить все состояния одного экрана.',
      materials: [{ id: 'demo-cases', title: 'Сценарии проверки · демо',
        body: 'Загрузка: отображается индикатор. Пустой ответ: доступно создание проекта. Ошибка: есть действие для повторной попытки.' }],
      gratitude: { author: 'Михаил · демо', date: '2026-12-11T08:00:00Z',
        message: 'Спасибо, что предусмотрел пустой ответ и сбой загрузки. Это помогло проверке сценария.' } } : {}),
    ...(index === 1 ? { method: 'mentored' } : {}),
    ...(index === 2 ? { method: 'collaborative' } : {}),
    ...(index === 3 ? { method: 'reviewing' } : {}),
    ...(index === 4 ? { status: 'revoked' } : {}),
    ...(index === 5 ? { method: 'delegated' } : {})
  }));
}
