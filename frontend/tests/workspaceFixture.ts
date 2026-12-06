import type { Page } from '@playwright/test';
import type { LocalWorkspace } from '../src/data/useLocalWorkspace';

export function savedWorkspace(page: Page): Promise<LocalWorkspace> {
  return page.evaluate(async () => {
    const storePath = '/src/data/useLocalWorkspace.ts';
    const demoPath = '/src/data/workspace.ts';
    const { readStoredWorkspace } = await import(storePath);
    const { loadWorkspace } = await import(demoPath);
    return readStoredWorkspace((await loadWorkspace()).user);
  });
}
