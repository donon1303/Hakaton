import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './app/App';
import { loadWorkspace } from './data/workspace';
import './styles/tokens.css';
import './styles/screen.css';

const root = createRoot(document.getElementById('root')!);
loadWorkspace().then(data => {
  root.render(<StrictMode><HashRouter><App data={data} /></HashRouter></StrictMode>);
}).catch(() => root.render(<p role="alert">Не удалось загрузить рабочее пространство.</p>));
