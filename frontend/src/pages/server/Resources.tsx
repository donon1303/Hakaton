import { useCallback, useEffect, useState } from 'react';
import { api, problem, type Source, type ServerTask } from '../../data/projectApi';
import { AgentPrompt, TaskDialog } from '../tasks/TaskDialogs';

export function useResource<T>(key: string, request: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data?: T; error?: string; key: string; loading: boolean }>({ key, loading: true });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState(old => ({ key, loading: true, data: old.key === key ? old.data : undefined }));
    request(signal).then(data => {
      if (!signal.aborted) setState({ data, key, loading: false });
    }, cause => {
      if (signal.aborted) return;
      const error = problem(cause);
      setState(old => ({ ...old, loading: false, error,
        data: /^HTTP 40[134]/.test(error) ? undefined : old.data }));
    });
    return () => controller.abort();
    // The key contains every request parameter. Updating UI state must not re-fetch.
  }, [key, attempt]);
  const retry = useCallback(() => {
    setState(old => ({ ...old, error: undefined, loading: true }));
    setAttempt(n => n + 1);
  }, []);
  const current = key === state.key;
  return {
    loading: !current || state.loading, error: current ? state.error : undefined,
    data: current ? state.data : undefined, retry
  };
}

export function Loading({ loading, error, retry }: { loading: boolean; error?: string; retry: () => void }) {
  return loading ? <p role="status">Загрузка…</p> : error ? <div className="server-alert" role="alert">{error}
    <button type="button" className="task-source" onClick={retry}>Повторить</button></div> : null;
}

export function SourceDialog({ source, close }: { source: Source; close: () => void }) {
  const doc = useResource(source.id, signal => api.document(source, signal));
  return <TaskDialog title={source.title} onClose={close} titleIcon="document">
    <Loading {...doc} />
    {doc.data != null && <div className="server-copy">{doc.data || 'В документе пока нет текста.'}</div>}
  </TaskDialog>;
}

export function BriefDialog({ task, close }: { task: ServerTask; close: () => void }) {
  const brief = useResource(task.id, signal => api.brief(task.id, signal));
  const [draft, setDraft] = useState<string>();
  return <TaskDialog title="Задание агенту" onClose={close} titleIcon="sparks">
    <Loading {...brief} />
    {brief.data && <AgentPrompt fromServer task={task} prompt={draft ?? brief.data} onChange={setDraft} />}
  </TaskDialog>;
}

export function dateLabel(value: string) {
  const date = new Date(value);
  return isNaN(+date) ? '' : date.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
