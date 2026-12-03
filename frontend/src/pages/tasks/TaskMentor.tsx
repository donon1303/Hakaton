import type { MentorMode, Task, TaskProgress } from '../../data/model';
import { mentorModes } from '../../data/taskService';
import { Icon } from '../../components/Icon';

const modes = Object.keys(mentorModes) as MentorMode[];

export function TaskMentor({ task, progress, onMode, onStep, onAgent, onResult, agentAllowed }: {
  task: Task; progress: TaskProgress;
  onMode: (mode: MentorMode) => void; onStep: (step: number) => void;
  onAgent: () => void; onResult: () => void; agentAllowed: boolean;
}) {
  const { mode } = progress;
  const { next, steps } = task.mentorship;
  const step = Math.min(progress.step, steps.length - 1);
  return <aside className="task-mentor" aria-labelledby="task-mentor-title">
    <h2 id="task-mentor-title">Твой ИИ-наставник</h2>
    <div className="mentor-modes" role="group" aria-label="Уровень наставничества">
      {modes.map(item => <button key={item} type="button" aria-pressed={mode === item}
        onClick={() => onMode(item)}>{mentorModes[item]}</button>)}
    </div>
    <div className="mentor-copy" aria-live="polite">
      {mode === 'independent' && <p>Выбери способ выполнения самостоятельно. Требования, критерии и инструменты доступны.</p>}
      {mode === 'mentor' && <>
        <h3>Рекомендуемый следующий шаг</h3>
        <p>{next.title}</p>
        <p className="mentor-explanation">{next.explanation}</p>
      </>}
      {mode === 'guided' && steps[step] && <>
        <h3>Шаг {step + 1} из {steps.length} · {steps[step].title}</h3>
        <p>{steps[step].explanation}</p>
        <div className="mentor-step-actions">
          <button className="task-button task-secondary" type="button" disabled={step === 0} onClick={() => onStep(step - 1)}>Назад</button>
          <button className="task-button task-secondary" type="button" disabled={step === steps.length - 1} onClick={() => onStep(step + 1)}>Следующий шаг</button>
        </div>
      </>}
    </div>
    <div className="mentor-actions">
      {agentAllowed && <button type="button" className="task-button task-primary" onClick={onAgent}>
        <Icon name="sparks" />Подготовить задание агенту
      </button>}
      {(agentAllowed || progress.result || progress.status === 'done') &&
        <button type="button" className="task-button task-secondary" onClick={onResult}>
          {agentAllowed && <Icon name="paperclip" />}{agentAllowed ? 'Прикрепить результат' : 'Посмотреть результат'}
        </button>}
    </div>
  </aside>;
}
