import type { ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import type { ProfileActions } from '../pages/onboarding/PersonalProfile';
import type { ProjectPicker } from '../components/Header';
import type { TeamSettings } from '../data/teamModel';
import type { WorkspaceData } from '../data/model';
import { HomePage } from '../pages/home/HomePage';
import { AppLayout } from './AppLayout';
import { sections } from './sections';
import { TaskOverview } from '../pages/tasks/TaskOverview';
import { TaskDetails } from '../pages/tasks/TaskDetails';
import { useTaskProgress, type TaskProgressStore } from '../data/useTaskProgress';
import type { MemoryEntry } from '../data/personalMemory';
import type { AppPreferences } from '../data/appPreferences';
import { recommendTask, sprintWithProgress } from '../data/taskService';
import '../pages/tasks/tasks.css';
import { AssistantPage } from '../pages/assistant/AssistantPage';
import { ProjectPage } from '../pages/project/ProjectPage';
import { TeamPage } from '../pages/team/TeamPage';
import { useTeam } from '../data/useTeam';
import { sharedChatProposals } from '../data/teamModel';
import { useChat } from '../data/useChat';
import type { SkillDevelopmentActions } from '../components/SkillProposalDetails';
import { notificationEvents, useNotifications } from '../data/notifications';

interface WorkspaceNavigation {
  picker: ProjectPicker;
  profileActions: ProfileActions;
  preferences: AppPreferences;
  development: SkillDevelopmentActions;
  privateMemory?: readonly MemoryEntry[];
  onSettingsChange?: (settings: TeamSettings) => boolean;
  onReset?: () => void;
}

export function App({ data, onReset, picker, profileActions, onSettingsChange, preferences, privateMemory, development }: { data: WorkspaceData } & WorkspaceNavigation) {
  const store = useTaskProgress(data.user.id, data.project.id, data.onboarding?.mentorMode, data);
  const team = useTeam(data, onSettingsChange);
  const chat = useChat(data, store, team.settings, privateMemory);
  const proposals = [...new Map([...team.proposals, ...sharedChatProposals(chat.dialogues)].map(p => [p.id, p])).values()];
  const notifications = useNotifications(data, notificationEvents(data, proposals, store.get, development.offers), preferences);
  const navigate = useNavigate();
  const recommendation = recommendTask(data.tasks, data.user.id, store.get);
  const sprint = data.sprint && sprintWithProgress(data.sprint, data.tasks, store.get);
  const details = { ...data, sprint };
  const pages: Record<string, ReactNode> = {
    '/': <HomePage data={details} recommendation={recommendation} progressFor={store.get} onQuestion={question => {
      const id = chat.send(undefined, question, {});
      if (id) navigate('/assistant?dialog=' + encodeURIComponent(id));
      return Boolean(id);
    }} />,
    '/assistant': <AssistantPage data={data} chat={chat} />,
    '/project': <ProjectPage data={details} proposals={proposals} store={store} />,
    '/team': <TeamPage data={details} team={team} tasks={store} proposals={proposals} />,
    '/tasks': <TaskOverview sprint={sprint} tasks={data.tasks} recommendation={recommendation} store={store} />
  };
  return <Routes>
    <Route element={<AppLayout development={development} notifications={notifications} profileActions={profileActions} data={details} onReset={onReset} picker={picker} />}>
      {sections.map(section =>
        <Route key={section.path} path={section.path} element={pages[section.path] ?? <h1>{section.label}</h1>} />
      )}
      <Route path="/tasks/:taskId" element={<SelectedTask data={data} store={store} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>;
}

function SelectedTask({ data, store }: { data: WorkspaceData; store: TaskProgressStore }) {
  const { taskId } = useParams();
  const task = data.tasks.find(item => item.id === taskId);
  return task ? <TaskDetails key={task.id} task={task} store={store}
    decision={task.id === data.recommendedTaskId ? data.decision : undefined} /> : <section className="tasks-view">
    <h1>Задача не найдена</h1>
    <Link className="task-back" to="/tasks">Все задачи</Link>
  </section>;
}
