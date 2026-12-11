import { useEffect, useState } from 'react';

export interface PortfolioCase {
  id: string;
  projectId: string;
  title: string;
  workIds: string[];
}
export interface WorkPresentation { description?: string; hidden?: boolean }
interface Portfolio {
  works: Record<string, WorkPresentation>;
  cases: PortfolioCase[];
  hasError: boolean;
}

export function portfolioPrefix(ownerId: string, guest: boolean) {
  return 'ai-teamlead.portfolio.v1:' + (guest ? 'demo:' : 'profile:') + encodeURIComponent(ownerId) + ':';
}

function readPortfolio(prefix: string): Portfolio {
  const works: Portfolio['works'] = Object.create(null);
  const cases: PortfolioCase[] = [];
  let hasError = false;
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      try {
        const suffix = key.slice(prefix.length);
        const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
        const separator = suffix.indexOf(':');
        const field = suffix.slice(0, separator);
        const id = decodeURIComponent(suffix.slice(separator + 1));
        if (field === 'description' && typeof value === 'string') (works[id] ??= {}).description = value;
        else if (field === 'hidden' && typeof value === 'boolean') (works[id] ??= {}).hidden = value;
        else if (field === 'case' && value && typeof value === 'object') {
          const item = value as PortfolioCase;
          if (item.id !== id || typeof item.projectId !== 'string' || typeof item.title !== 'string' ||
            !Array.isArray(item.workIds) || item.workIds.length < 2 || !item.workIds.every(id => typeof id === 'string')) {
            throw new Error('Invalid case');
          }
          cases.push(item);
        } else throw new Error('Invalid portfolio setting');
      } catch { hasError = true; }
    }
  } catch { hasError = true; }
  return { works, cases, hasError };
}

export function useContributionPortfolio(ownerId: string, guest: boolean) {
  const prefix = portfolioPrefix(ownerId, guest);
  const [portfolio, setPortfolio] = useState(() => readPortfolio(prefix));
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(prefix)) setPortfolio(readPortfolio(prefix));
    }
    window.addEventListener('storage', refresh);
    setPortfolio(readPortfolio(prefix));
    return () => window.removeEventListener('storage', refresh);
  }, [prefix]);

  async function write(key: string, value: unknown, expected: string | null): Promise<string> {
    const apply = () => {
      const current = localStorage.getItem(key);
      const next = JSON.stringify(value);
      if (current === next) return '';
      if (current !== expected) return 'Эта запись изменилась в другом окне. Открой актуальные данные и повтори правку.';
      localStorage.setItem(key, next);
      return '';
    };
    try {
      const error = navigator.locks ? await navigator.locks.request(key, apply) : apply();
      setPortfolio(readPortfolio(prefix));
      return error;
    } catch { return 'Не удалось сохранить изменения портфолио.'; }
  }

  return {
    ...portfolio,
    describe: (id: string, description: string, previous?: string) => write(prefix + 'description:' + encodeURIComponent(id),
      description, previous === undefined ? null : JSON.stringify(previous)),
    hide: (id: string, hidden: boolean, previous?: boolean) => write(prefix + 'hidden:' + encodeURIComponent(id),
      hidden, previous === undefined ? null : JSON.stringify(previous)),
    createCase: (projectId: string, title: string, workIds: string[]) => {
      const ids = [...new Set(workIds)].sort();
      if (!title.trim() || ids.length < 2) return Promise.resolve('Укажи название и выбери хотя бы две работы.');
      const id = JSON.stringify([projectId, ids]);
      return write(prefix + 'case:' + encodeURIComponent(id), { id, projectId, title: title.trim(), workIds: ids }, null);
    }
  };
}
