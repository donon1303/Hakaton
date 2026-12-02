import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { WorkspaceData } from '../data/model';
import { HomePage } from '../pages/home/HomePage';
import { AppLayout } from './AppLayout';
import { sections } from './sections';

export function App({ data }: { data: WorkspaceData }) {
  const pages: Record<string, ReactNode> = {
    '/': <HomePage data={data} />
  };
  return <Routes>
    <Route element={<AppLayout data={data} />}>
      {sections.map(section =>
        <Route key={section.path} path={section.path} element={pages[section.path] ?? <h1>{section.label}</h1>} />
      )}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>;
}
