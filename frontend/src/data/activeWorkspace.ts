const key = 'ai-teamlead-active-workspace';

// This preference is only a route choice. Do not save payloads or reuse local demo state.
export function rememberWorkspace(path: string) {
  try {
    if (path === '/server' || path.startsWith('/server/')) localStorage.setItem(key, 'server');
    else localStorage.removeItem(key);
  } catch { /* Works without storage; only restoring the route is unavailable. */ }
}

export function restoreWorkspace() {
  // An explicit link (including #/) takes precedence over the last selection.
  if (window.location.hash) return;
  try {
    if (localStorage.getItem(key) === 'server') history.replaceState(history.state, '', '#/server');
  } catch { /* Starting on the default route is safe. */ }
}
