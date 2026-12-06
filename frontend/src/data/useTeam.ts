import { useEffect, useState } from 'react';
import { teamStorageKey } from './workspaceStorage';
import type { WorkspaceData } from './model';
import type { CouncilDraft, CouncilPosition, CouncilProposal, TeamSettings } from './teamModel';
import { autonomyModes, defaultTeamSettings, demoCouncilProposals, initiativeModes, normalizeTeamSettings } from './teamModel';

import { importCouncil, projectProposals, publish } from './projectCouncil';

interface TeamState {
  settings: TeamSettings;
  proposals: CouncilProposal[];
  positions: Record<string, CouncilPosition>;
}

function readTeam(key: string): TeamState {
  const value: Partial<TeamState> = JSON.parse(localStorage.getItem(key) ?? '{}');
  if (value.proposals && (!Array.isArray(value.proposals) || value.proposals.some(item =>
    !item?.id || !Array.isArray(item.taskIds) || !Array.isArray(item.materialIds)))) throw new Error('Invalid team proposals');
  const settings = value.settings;
  const autonomy = Object.hasOwn(autonomyModes, settings?.autonomy ?? '') ? settings!.autonomy : defaultTeamSettings.autonomy;
  const initiative = Object.hasOwn(initiativeModes, settings?.initiative ?? '') ? settings!.initiative : defaultTeamSettings.initiative;
  const permissions = {
    analyze: settings?.permissions?.analyze !== false,
    propose: settings?.permissions?.propose !== false,
    edit: autonomy === 'autonomous' && settings?.permissions?.edit === true
  };
  return { settings: { autonomy, initiative, permissions }, proposals: value?.proposals ?? [], positions: value?.positions ?? {} };
}

export function useTeam(data: WorkspaceData, onSettingsChange?: (settings: TeamSettings) => boolean) {
  const key = teamStorageKey(data.user.id, data.project.id);
  const [initial] = useState(() => {
    try { return { state: readTeam(key), error: '' }; }
    catch { return { state: { settings: defaultTeamSettings, proposals: [], positions: {} } satisfies TeamState,
      error: 'Не удалось загрузить локальные данные команды.' }; }
  });
  const [state, setState] = useState<TeamState>(initial.state);
  const [saveError, setSaveError] = useState('');

  const [published, setPublished] = useState(() => {
    try { return projectProposals(data.project.id); } catch { return []; }
  });
  const memberIds = data.onboarding?.members.map(m => m.id).join(',');
  useEffect(() => {
    function refresh() {
      try { setPublished(projectProposals(data.project.id)); setState(readTeam(key)); }
      catch { setSaveError('Не удалось прочитать публикации совета.'); }
    }
    try { importCouncil(data); } catch { setSaveError('Не удалось перенести часть публикаций совета.'); }
    refresh();
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === key || event.key.startsWith('ai-teamlead.council.v2:')) refresh();
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener('council-publication', refresh);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('council-publication', refresh); };
  }, [key, memberIds]);

  function save(next: TeamState) {
    if (initial.error) return false;
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch {
      setSaveError('Не удалось сохранить изменения. Попробуй ещё раз.');
      return false;
    }
    setState(next);
    setSaveError('');
    return true;
  }

  function changeSettings(settings: TeamSettings) {
    const next = normalizeTeamSettings(settings);
    return data.onboarding ? onSettingsChange?.(next) ?? false : save({ ...state, settings: next });
  }

  function createProposal(draft: CouncilDraft) {
    const { title, proposed, reason } = draft;
    if (!title.trim() || !proposed.trim() || !reason.trim()) return;
    const id = 'council-' + crypto.randomUUID();
    const proposal: CouncilProposal = { ...draft, title: title.trim(), proposed: proposed.trim(), reason: reason.trim(),
      id, author: data.user.name, status: 'pending', publishedAt: new Date().toISOString() };
    try {
      publish(data.project.id, data.user.id, proposal);
      setPublished(projectProposals(data.project.id));
      setSaveError('');
      return id;
    } catch { setSaveError('Не удалось сохранить предложение совета.'); }
  }

  function setPosition(id: string, position: CouncilPosition) {
    return save({ ...state, positions: { ...state.positions, [id]: position } });
  }

  return {
    settings: data.onboarding?.settings ?? state.settings, settingsEditable: !data.onboarding || !!onSettingsChange,
    proposals: [...published, ...(data.demo ? demoCouncilProposals(data) : [])], positions: state.positions,
    changeSettings, createProposal, setPosition, error: initial.error || saveError
  };
}

export type TeamStore = ReturnType<typeof useTeam>;
