import { useState, type ReactNode } from 'react';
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
import { resetDemoState } from '../data/workspaceStorage';
import { recommendTask, sprintWithProgress } from '../data/taskService';
import '../pages/tasks/tasks.css';
import { AssistantPage } from '../pages/assistant/AssistantPage';
import { ProjectPage } from '../pages/project/ProjectPage';
import { TeamPage } from '../pages/team/TeamPage';
import { useTeam } from '../data/useTeam';
import { sharedChatProposals } from '../data/teamModel';
import { useChat } from '../data/useChat';

interface WorkspaceNavigation { onLeave: () => void; leaveLabel: string; picker: ProjectPicker; profileActions: ProfileActions; onSettingsChange?: (settings: TeamSettings) => boolean }

export function App({ data, ...navigation }: { data: WorkspaceData } & WorkspaceNavigation) {
  const [resetCount, setResetCount] = useState(0);
  const navigate = useNavigate();
  function reset() {
    if (!resetDemoState(data)) return false;
    navigate('/', { replace: true });
    setResetCount(count => count + 1);
    return true;
  }
  return <Workspace key={resetCount} data={data} onReset={data.demo ? reset : undefined} {...navigation} />;
}

function Workspace({ data, onReset, onLeave, leaveLabel, picker, profileActions, onSettingsChange }: { data: WorkspaceData; onReset?: () => boolean } & WorkspaceNavigation) {
  const store = useTaskProgress(data.user.id, data.project.id, data.onboarding?.mentorMode);
  const team = useTeam(data, onSettingsChange);
  const chat = useChat(data, store, team.settings);
  const proposals = [...team.proposals, ...sharedChatProposals(chat.dialogues)];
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
    <Route element={<AppLayout profileActions={profileActions} data={details} onReset={onReset} onLeave={onLeave} leaveLabel={leaveLabel} picker={picker} />}>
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
