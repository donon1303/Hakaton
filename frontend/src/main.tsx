import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { EntryRouter } from './app/EntryRouter';
import { loadWorkspace } from './data/workspace';
import { restoreWorkspace } from './data/activeWorkspace';
import './styles/tokens.css';
import './styles/screen.css';

restoreWorkspace();
const root = createRoot(document.getElementById('root')!);
root.render(<p role="status">Загружаем рабочее пространство…</p>);
loadWorkspace().then(data => {
  root.render(<StrictMode><HashRouter><EntryRouter demo={data} /></HashRouter></StrictMode>);
}).catch(() => root.render(<p role="alert">Не удалось загрузить рабочее пространство.</p>));
