import type { ChatDialogue } from './chatModel';
import type { WorkspaceData } from './model';
import { sharedChatProposals, type CouncilProposal } from './teamModel';
import { chatStorageKey, teamStorageKey, councilKeys, councilPrefix } from './workspaceStorage';

export function publish(project: string, user: string, proposal: CouncilProposal, migrate = false) {
  const key = councilPrefix(project, user) + encodeURIComponent(proposal.id);
  // Only public proposal fields cross the profile boundary. The author's link stays in private chat.
  const { id, author, title, reason, current, proposed, status, publishedAt, resolvedAt, taskIds, materialIds } = proposal;
  const raw = JSON.stringify({ id, author, title, reason, current, proposed, status, publishedAt, resolvedAt, taskIds, materialIds });
  const old = localStorage.getItem(key);
  if (old === raw) return;
  if (migrate && old !== null) {
    // A durable chat decision can repair an interrupted projection, but can never reopen a closed proposal.
    if (!proposal.resolvedAt || JSON.parse(old).status !== 'pending') return;
  }
  localStorage.setItem(key, raw);
}

export function importCouncil(data: WorkspaceData) {
  const members = new Set(data.onboarding?.members.map(m => m.id) ?? [data.user.id]);
  if (data.demo) {
    const prefixes = [chatStorageKey('', data.project.id), teamStorageKey('', data.project.id)];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const prefix = prefixes.find(prefix => key?.startsWith(prefix));
      if (key && prefix) members.add(decodeURIComponent(key.slice(prefix.length)));
    }
  }
  let incomplete = false;
  for (const id of members) {
    try {
      const team = JSON.parse(localStorage.getItem(teamStorageKey(id, data.project.id)) ?? '{}');
      for (const item of team.proposals ?? []) publish(data.project.id, id, item, true);
    } catch { incomplete = true; }
    try {
      const chats: ChatDialogue[] = JSON.parse(localStorage.getItem(chatStorageKey(id, data.project.id)) ?? '[]');
      for (const item of sharedChatProposals(chats)) publish(data.project.id, id, item, true);
    } catch { incomplete = true; }
  }
  if (incomplete) throw new Error('Incomplete council migration');
}
export function projectProposals(project: string): CouncilProposal[] {
  const proposals = councilKeys(project).map(k => JSON.parse(localStorage.getItem(k)!)).filter(Boolean) as CouncilProposal[];
  return [...new Map(proposals.map(p => [p.id, p])).values()].sort((a,b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
}
