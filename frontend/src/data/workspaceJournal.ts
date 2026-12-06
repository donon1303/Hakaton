// Each action is one synchronous, atomic setItem at a fresh key. Concurrent tabs never
// overwrite one another's actions. Array records are addressed by ID, never by index.
import type { LocalWorkspace } from './useLocalWorkspace';
import { object, validDraft, validProfile } from './workspaceValidation';

export const localWorkspaceKey = 'ai-teamlead.local-workspace.v1';
export const journalPrefix = 'ai-teamlead.workspace-change.v2:';
export const backupKey = 'ai-teamlead.workspace-backup.v1';
type Segment = string | { id: string } | { member: string };
type Change = { path: Segment[]; value?: unknown; before?: unknown; insert?: number };
type Action = { changes: Change[]; session?: LocalWorkspace['session'] };
type Dict = Record<string, unknown>;
const rows = (v: unknown): v is (Dict & { id: string })[] =>
  Array.isArray(v) && v.every(row => object(row) && typeof row.id === 'string');
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

function diff(before: unknown, value: unknown, path: Segment[], changes: Change[]) {
  if (before === value) return;
  if (object(before) && object(value)) {
    for (const k of new Set([...Object.keys(before), ...Object.keys(value)])) {
      diff(before[k], value[k], [...path, k], changes);
    }
  } else if (path.at(-1) === 'memberIds' && Array.isArray(before) && Array.isArray(value)) {
    for (const member of before) if (!value.includes(member)) changes.push({ path: [...path, { member }], before: member });
    for (const member of value) if (!before.includes(member)) changes.push({ path: [...path, { member }], value: member });
  } else if (rows(before) && rows(value)) {
    const old = new Map(before.map(row => [row.id, row]));
    const ids = new Set(value.map(row => row.id));
    for (const row of before) if (!ids.has(row.id)) changes.push({ path: [...path, { id: row.id }], before: row });
    value.forEach((row, insert) => {
      const field = [...path, { id: row.id }];
      if (!old.has(row.id)) changes.push({ path: field, value: row, insert });
      else diff(old.get(row.id), row, field, changes);
    });
  } else if (!same(before, value)) {
    changes.push({ path, before, value });
  }
}

function applyChange(root: LocalWorkspace, change: Change, commit: boolean) {
  let parent: unknown = root;
  for (const [i, field] of change.path.entries()) {
    const last = i === change.path.length - 1;
    if (typeof field === 'string') {
      if (!object(parent) || ['__proto__', 'constructor', 'prototype'].includes(field)) return false;
      const previous = Object.hasOwn(parent, field) ? parent[field] : undefined;
      if (!last) { parent = previous; continue; }
      if (!same(previous, change.before) && !same(previous, change.value)) return false;
      if (!commit) continue;
      if (change.value === undefined) delete parent[field];
      else parent[field] = structuredClone(change.value);
    } else if ('member' in field) {
      if (!Array.isArray(parent) || !last) return false;
      const index = parent.indexOf(field.member);
      if (commit && change.value === undefined && index >= 0) parent.splice(index, 1);
      if (commit && change.value !== undefined && index < 0) parent.push(field.member);
    } else {
      if (!Array.isArray(parent)) return false;
      const index = parent.findIndex(row => row?.id === field.id);
      if (!last) { parent = parent[index]; continue; }
      if (change.value === undefined) {
        if (commit && index >= 0) parent.splice(index, 1);
      } else if (index < 0 && change.insert !== undefined) {
        if (commit) parent.splice(change.insert, 0, structuredClone(change.value));
      } else if (!same(parent[index], change.value)) return false;
    }
  }
  return true;
}

function applyAction(workspace: LocalWorkspace, action: Action) {
  // Paths in one diff address disjoint leaves. Validate the entire action before applying any leaf.
  if (!action.changes.every(change => applyChange(workspace, change, false))) return false;
  for (const change of action.changes) {
    const [table, row, field] = change.path;
    if (table !== 'profiles' || !row || typeof row === 'string' || !('id' in row)) continue;
    const name = field === 'name' ? change.value : change.insert !== undefined && object(change.value) ? change.value.name : undefined;
    if (typeof name === 'string' && workspace.profiles.some(p => p?.id !== row.id &&
        p?.name?.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) return false;
  }
  for (const change of action.changes) applyChange(workspace, change, true);
  if (action.session) workspace.session = action.session;
  return true;
}

type Recovery = { kind: 'draft' | 'profile'; record: unknown }[];
type Checkpoint = { workspace: LocalWorkspace; included: string[]; clock: number; conflicts?: string[]; recovery?: Recovery };
const checkpointKey = 'ai-teamlead.workspace-checkpoint.v2';
export const workspaceEvent = (key: string | null) => !key || key === localWorkspaceKey ||
  key === checkpointKey || key.startsWith(journalPrefix);

interface JournalState { workspace: LocalWorkspace; clock: number; keys: string[]; conflicts: Set<string>; included: Set<string>; recovery: Recovery }
export function readJournal(base: LocalWorkspace): JournalState {
  const saved = localStorage.getItem(checkpointKey);
  const checkpoint: Checkpoint | undefined = saved ? JSON.parse(saved) : undefined;
  const workspace = checkpoint?.workspace ?? structuredClone(base);
  const included = new Set(checkpoint?.included);
  const keys = Object.keys(localStorage).filter(key => key.startsWith(journalPrefix) && !included.has(key));
  let clock = checkpoint?.clock ?? 0;
  const conflicts = new Set(checkpoint?.conflicts);
  for (const key of keys.sort()) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    clock = Math.max(clock, Number(key.slice(journalPrefix.length).split(':')[0]));
    try {
      if (!applyAction(workspace, JSON.parse(raw))) conflicts.add(key);
    } catch { conflicts.add(key); }
  }
  if (localStorage.getItem(checkpointKey) !== saved) return readJournal(base);
  const recovery = checkpoint?.recovery ?? [];
  workspace.drafts = workspace.drafts.filter(draft => {
    if (validDraft(draft)) return true;
    recovery.push({ kind: 'draft', record: draft });
    return false;
  });
  workspace.profiles = workspace.profiles.filter(profile => {
    if (validProfile(profile)) return true;
    recovery.push({ kind: 'profile', record: profile });
    return false;
  });
  if (workspace.demoProfile && !validProfile(workspace.demoProfile)) {
    recovery.push({ kind: 'profile', record: workspace.demoProfile });
    delete workspace.demoProfile;
  }
  return { workspace, clock, keys, conflicts, included, recovery };
}

export function saveAction(base: LocalWorkspace, before: LocalWorkspace, next: LocalWorkspace) {
  const state = readJournal(base);
  const changes: Change[] = [];
  for (const field of new Set([...Object.keys(before), ...Object.keys(next)] as (keyof LocalWorkspace)[])) {
    if (field !== 'session') diff(before[field], next[field], [field], changes);
  }
  const action: Action = { changes, session: next.session };
  const trial = state.workspace;
  if (!applyAction(trial, action)) throw new Error('conflict');
  const raw = localStorage.getItem(localWorkspaceKey);
  if (raw !== null && localStorage.getItem(backupKey) === null) localStorage.setItem(backupKey, raw);
  const key = journalPrefix + String(state.clock + 1).padStart(16, '0') + ':' + crypto.randomUUID();
  localStorage.setItem(key, JSON.stringify(action));
  // The change is durable before returning. Checkpoints only bound replay cost.
  if (state.keys.length >= 31 && globalThis.navigator?.locks) {
    void navigator.locks.request(checkpointKey, { ifAvailable: true }, lock => {
      if (!lock) return;
      const current = readJournal(base);
      if (current.keys.length < 32) return;
      for (const id of current.keys.filter(id => current.conflicts.has(id))) {
        const raw = localStorage.getItem(id);
        if (raw !== null) localStorage.setItem('ai-teamlead.workspace-recovery.v2:' + id.slice(journalPrefix.length), raw);
      }
      const included = [...current.included].filter(id => localStorage.getItem(id) !== null).concat(current.keys);
      localStorage.setItem(checkpointKey, JSON.stringify({ workspace: current.workspace, clock: current.clock, included, conflicts: [...current.conflicts], recovery: current.recovery }));
      for (const id of included) localStorage.removeItem(id);
    }).catch(() => { /* Journal remains durable if there is no space for a checkpoint. */ });
  }
  return { key, workspace: trial };
}
