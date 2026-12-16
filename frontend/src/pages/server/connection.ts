import { useEffect, useState } from 'react';
import { api, problem, watchConnection } from '../../data/projectApi';

const offlineMessage = 'Устройство не в сети.';

export function useServerConnection(refresh: () => void) {
  const [problemText, setProblem] = useState(() => navigator.onLine ? '' : offlineMessage);

  useEffect(() => {
    let unreachable = !navigator.onLine;
    let request: AbortController | undefined;
    function lost(reason: string) {
      request?.abort();
      unreachable = true;
      setProblem(reason);
    }
    function check() {
      if (document.hidden || !navigator.onLine || request) return;
      const active = new AbortController();
      request = active;
      void api.health(active.signal).then(() => {
        if (active.signal.aborted || !unreachable) return;
        unreachable = false;
        refresh();
        setProblem('');
      }, cause => {
        if (!active.signal.aborted) lost(problem(cause));
      }).finally(() => { if (request === active) request = undefined; });
    }
    const offline = () => lost(offlineMessage);
    const stop = watchConnection(lost, () => {
      if (!navigator.onLine) return;
      request?.abort();
      unreachable = false;
      setProblem('');
    });
    window.addEventListener('offline', offline);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    // A healthy heartbeat only re-enables actions after a fresh snapshot.
    const timer = window.setInterval(check, 4_000);
    return () => {
      request?.abort();
      stop();
      window.clearInterval(timer);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refresh]);

  return problemText;
}
