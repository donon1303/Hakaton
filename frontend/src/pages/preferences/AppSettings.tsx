import { useEffect, useId, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { DemoResetDialog } from '../../components/DemoResetDialog';
import { TaskDialog } from '../tasks/TaskDialogs';
import { interfaceScales, type AppPreferences, type NotificationCategory } from '../../data/appPreferences';
import { version } from '../../../package.json';
import { SettingsSelect } from './SettingsSelect';
import './preferences.css';

const sections = [
  { id: 'general', label: 'Общие', icon: 'settings' },
  { id: 'appearance', label: 'Внешний вид', icon: 'layers' },
  { id: 'notifications', label: 'Уведомления', icon: 'bell' },
  { id: 'data', label: 'Управление данными', icon: 'document' },
  { id: 'about', label: 'О приложении', icon: 'info' }
] as const;

const categories: Record<NotificationCategory, string> = {
  tasks: 'Назначение и разблокировка задач', decisions: 'Командные решения',
  reviews: 'Результаты проверки задач', recommendations: 'Рекомендации ИИ'
};

const scales = interfaceScales.map(value => ({ value, label: value + '%' }));
const motionModes = [
  { value: 'system', label: 'Как в системе' },
  { value: 'on', label: 'Включены' },
  { value: 'minimal', label: 'Минимальные' }
] as const;

function SettingRow({ title, description, children }: { title: string; description?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="preferences-row">
    <div><span id={id}>{title}</span>{description && <p>{description}</p>}</div>
    {children(id)}
  </div>;
}

function Toggle({ id, checked, disabled, onChange }: {
  id: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void;
}) {
  return <input className="preferences-toggle" type="checkbox" role="switch" aria-labelledby={id}
    checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />;
}

export function AppSettings({ preferences, guest, onChange, onClose, onReset }: {
  preferences: AppPreferences;
  guest: boolean;
  onChange: (value: AppPreferences) => boolean;
  onClose: () => void;
  onReset?: () => boolean;
}) {
  const [section, setSection] = useState<typeof sections[number]['id']>('general');
  const [systemAvailable, setSystemAvailable] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [error, setError] = useState('');
  const [linkError, setLinkError] = useState(false);
  const titleId = useId();
  const audioAvailable = typeof AudioContext !== 'undefined';
  useEffect(() => {
    let active = true;
    void window.teamLeadDesktop?.supportsNotifications().then(available => {
      if (active) setSystemAvailable(available);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  function set<K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) {
    setError(onChange({ ...preferences, [key]: value }) ? '' : 'Не удалось сохранить настройку на этом устройстве.');
  }

  return <TaskDialog className="preferences-dialog" title="Настройки" onClose={onClose}>
    <div className="preferences-layout">
      <nav className="preferences-nav" aria-label="Категории настроек">
        {sections.map(item => <button key={item.id} type="button" aria-current={item.id === section ? 'page' : undefined}
          onClick={() => setSection(item.id)}><Icon name={item.icon} />{item.label}</button>)}
      </nav>
      <section key={section} className="preferences-content" aria-labelledby={titleId} tabIndex={0}>
        <h3 id={titleId}>{sections.find(item => item.id === section)?.label}</h3>
        {section === 'general' && <SettingRow title="Открывать последний проект при запуске"
          description={guest ? 'В гостевом режиме восстанавливается демопроект. При отключении откроется приветствие.'
            : 'Если доступного проекта нет или параметр выключен, откроется раздел «Твои проекты».'}>
          {id => <Toggle id={id} checked={preferences.reopenProject} onChange={value => set('reopenProject', value)} />}
        </SettingRow>}
        {section === 'appearance' && <>
          <SettingRow title="Масштаб интерфейса">{id => <SettingsSelect label={id} value={preferences.scale}
            options={scales} onChange={value => set('scale', value)} />}</SettingRow>
          <SettingRow title="Анимации" description="Движение сферы, орбит и декоративные переходы.">
            {id => <SettingsSelect label={id} value={preferences.motion} options={motionModes} onChange={value => set('motion', value)} />}
          </SettingRow>
        </>}
        {section === 'notifications' && <>
          <SettingRow title="Системные уведомления" description={systemAvailable ? 'Показывать новые события рабочего проекта через ОС.'
            : 'Недоступно в этой среде. Уведомления доступны внутри приложения.'}>
            {id => <Toggle id={id} disabled={!systemAvailable} checked={systemAvailable && preferences.systemNotifications}
              onChange={value => set('systemNotifications', value)} />}
          </SettingRow>
          <SettingRow title="Звуки уведомлений">
            {id => <Toggle id={id} disabled={!audioAvailable} checked={audioAvailable && preferences.sounds} onChange={value => set('sounds', value)} />}
          </SettingRow>
          <h4>События</h4>
          <p className="preferences-hint">Выбери, какие события сопровождать системным уведомлением и звуком. Важные события остаются в приложении.</p>
          {Object.entries(categories).map(([key, title]) => {
            const category = key as NotificationCategory;
            return <SettingRow key={key} title={title}>{id => <Toggle id={id} checked={preferences.categories[category]}
              onChange={value => set('categories', { ...preferences.categories, [category]: value })} />}</SettingRow>;
          })}
        </>}
        {section === 'data' && <>
          <SettingRow title="Демопроект" description={onReset ? 'Восстановить исходные задачи, диалоги, предложения и другие данные демонстрации.'
            : 'Сброс доступен профилям с доступом к демопроекту.'}>
            {() => <button type="button" className="task-button task-secondary" disabled={!onReset} onClick={() => setResetOpen(true)}>Сбросить демоданные</button>}
          </SettingRow>
        </>}
        {section === 'about' && <div className="preferences-about">
          <div><img src="./assets/signal.svg" alt="" /><strong>AI TeamLead</strong></div>
          <p>Создавайте вместе. Развивайтесь с ИИ</p>
          <p>Уральский федеральный университет · кейс AI-native PDLC тренер</p>
          <p>Версия {version}</p>
          <a href="https://github.com/donon1303/Hakaton" target="_blank" rel="noopener noreferrer" className="task-source"
            onClick={event => {
              if (!window.teamLeadDesktop) return;
              event.preventDefault();
              void window.teamLeadDesktop.openProjectRepository().then(success => setLinkError(!success)).catch(() => setLinkError(true));
            }}>GitHub проекта <Icon name="external" /></a>
          {linkError && <p role="alert">Не удалось открыть GitHub.</p>}
        </div>}
      </section>
    </div>
    {error && <p className="preferences-error" role="alert">{error}</p>}
    {resetOpen && onReset && <DemoResetDialog onReset={onReset} onClose={() => setResetOpen(false)} />}
  </TaskDialog>;
}
