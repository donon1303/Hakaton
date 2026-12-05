import { useState } from 'react';
import { TaskDialog } from '../pages/tasks/TaskDialogs';

export function DemoResetDialog({ onClose, onReset }: { onClose: () => void; onReset: () => boolean }) {
  const [error, setError] = useState(false);
  return <TaskDialog title="Сбросить демоданные?" onClose={onClose}>
    <p className="task-dialog-summary">Задачи, результаты, диалоги, предложения, уведомления и настройки ИИ демопроекта вернутся к исходному состоянию. Личный профиль, фото, настройки приложения и обычные проекты сохранятся.</p>
    <div className="task-dialog-actions">
      <button type="button" autoFocus className="task-button task-secondary" onClick={onClose}>Отмена</button>
      <button type="button" className="task-button task-primary" onClick={() => {
        if (onReset()) onClose();
        else setError(true);
      }}>Подтвердить сброс</button>
    </div>
    {error && <p role="alert">Не удалось завершить сброс. Попробуй ещё раз.</p>}
  </TaskDialog>;
}
