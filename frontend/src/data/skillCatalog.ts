export const skillCatalog = [
  'Python', 'JavaScript', 'TypeScript', 'React', 'Vue', 'Angular', 'HTML', 'CSS', 'Node.js', 'FastAPI',
  'Django', 'Flask', 'Git', 'GitHub', 'Docker', 'Kubernetes', 'REST API', 'GraphQL', 'Linux', 'SQL',
  'PostgreSQL', 'Redis', 'Java', 'Kotlin', 'Swift', 'Go', 'Rust', 'C++', 'C#', 'CI/CD',
  'Machine Learning', 'Deep Learning', 'LLM', 'Prompt Engineering', 'ИИ-агенты', 'RAG', 'PyTorch',
  'TensorFlow', 'Обработка данных', 'NLP', 'Компьютерное зрение',
  'Figma', 'UI-дизайн', 'UX-дизайн', 'Прототипирование', 'Дизайн-системы', 'Пользовательские исследования',
  'Доступность интерфейсов', 'Визуальный дизайн',
  'Бизнес-анализ', 'Системный анализ', 'Анализ данных', 'Продуктовые исследования', 'CustDev',
  'SMARTER', 'Product Canvas', 'User Story Map', 'BPMN', 'UML', 'Продуктовые метрики',
  'Ручное тестирование', 'Автоматизированное тестирование', 'Playwright', 'Postman', 'Тестирование API',
  'Нагрузочное тестирование', 'Тест-дизайн',
  'Scrum', 'Kanban', 'Agile', 'Управление проектами', 'Командная работа', 'Публичные выступления',
  'Презентации', 'Техническая документация', 'Фасилитация'
] as const;

export const skillKey = (name: string) => name.trim().toLocaleLowerCase('ru');
