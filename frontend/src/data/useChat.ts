import { useRef, useState } from 'react';
import type { ChatContext, ChatDialogue, ChatIntent, ChatMessage, ChatProposal } from './chatModel';
import type { MemoryEntry } from './personalMemory';
import type { WorkspaceData } from './model';
import type { TaskProgressStore } from './useTaskProgress';
import { answerFromWorkspace } from './chatService';
import { sharedChatProposals, type TeamSettings } from './teamModel';

import { projectProposals, publish } from './projectCouncil';
import { chatStorageKey } from './workspaceStorage';

function readDialogues(key: string): ChatDialogue[] {
  const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(data)) throw new Error('Invalid dialogue history');
  return (data as ChatDialogue[]).map(dialogue => {
    if (!dialogue?.id || !Array.isArray(dialogue.messages)) throw new Error('Invalid dialogue');
    return { ...dialogue, messages: dialogue.messages.map(message =>
      message.reply.state === 'pending' ? { ...message, reply: { state: 'error' } } : message) };
  });
}

export function useChat(data: WorkspaceData, tasks: TaskProgressStore, settings: TeamSettings, privateMemory?: readonly MemoryEntry[]) {
  const key = chatStorageKey(data.user.id, data.project.id);
  const [initial] = useState(() => {
    try { return { dialogues: readDialogues(key), error: '' }; }
    catch { return { dialogues: [], error: 'Не удалось прочитать локальную историю диалогов.' }; }
  });
  const [dialogues, setDialogues] = useState(initial.dialogues);
  const [error, setError] = useState(initial.error);
  const current = useRef(dialogues);

  function commit(next: ChatDialogue[]) {
    if (initial.error) return false;
    current.current = next;
    setDialogues(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setError('');
    } catch {
      setError('Не удалось сохранить историю. Последние изменения доступны до закрытия приложения.');
    }
    return true;
  }

  function updateMessage(dialogueId: string, messageId: string, change: (message: ChatMessage) => ChatMessage) {
    const next = current.current.map(dialogue => dialogue.id === dialogueId
      ? { ...dialogue, updatedAt: new Date().toISOString(), messages: dialogue.messages.map(message => message.id === messageId ? change(message) : message) }
      : dialogue);
    if (!commit(next)) return false;
    const item = sharedChatProposals(next).find(p => p.id === 'proposal-' + messageId);
    if (item) {
      try { publish(data.project.id, data.user.id, item); globalThis.window?.dispatchEvent?.(new Event('council-publication')); }
      catch { setError('Не удалось обновить публикацию совета.'); return false; }
    }
    return true;
  }

  async function reply(dialogueId: string, message: ChatMessage) {
    try {
      const shared = projectProposals(data.project.id);
      const answer = await answerFromWorkspace(message, data, tasks.get, settings, shared, privateMemory);
      updateMessage(dialogueId, message.id, previous => ({ ...previous, reply: { state: 'ready', answer } }));
    } catch {
      updateMessage(dialogueId, message.id, previous => ({ ...previous, reply: { state: 'error' } }));
    }
  }

  function send(dialogueId: string | undefined, text: string, context: ChatContext, intent?: ChatIntent) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const existing = current.current.find(dialogue => dialogue.id === dialogueId);
    if (existing?.messages.some(message => message.reply.state === 'pending')) return;
    const idInQuestion = trimmed.match(/\bFE-\d+\b/i)?.[0].toUpperCase();
    const effectiveContext = idInQuestion && data.tasks.some(task => task.id === idInQuestion)
      ? { ...context, taskId: idInQuestion } : context;
    const message: ChatMessage = {
      id: crypto.randomUUID(), text: trimmed, intent, context: effectiveContext, reply: { state: 'pending' }
    };
    const firstLine = trimmed.split('\n')[0];
    const next: ChatDialogue = {
      id: existing?.id ?? crypto.randomUUID(),
      title: existing?.title ?? (firstLine.length > 58 ? firstLine.slice(0, 55) + '…' : firstLine),
      updatedAt: new Date().toISOString(), context: effectiveContext, messages: [...(existing?.messages ?? []), message]
    };
    if (!commit([next, ...current.current.filter(dialogue => dialogue.id !== next.id)])) return;
    void reply(next.id, message);
    return next.id;
  }

  function retry(dialogueId: string, messageId: string) {
    const dialogue = current.current.find(dialogue => dialogue.id === dialogueId);
    const message = dialogue?.messages.find(item => item.id === messageId);
    if (message?.reply.state !== 'error' || dialogue?.messages.some(item => item.reply.state === 'pending')) return;
    if (updateMessage(dialogueId, messageId, item => ({ ...item, reply: { state: 'pending' } }))) void reply(dialogueId, message);
  }

  function resolveProposal(dialogueId: string, messageId: string, status: Exclude<ChatProposal['status'], 'pending'>) {
    updateMessage(dialogueId, messageId, message => {
      if (message.reply.state !== 'ready') return message;
      const answer = message.reply.answer;
      const proposal = answer.proposal;
      if (proposal?.status !== 'pending') return message;
      return { ...message, reply: { state: 'ready', answer: { ...answer, proposal: { ...proposal, status, resolvedAt: new Date().toISOString() } } } };
    });
  }

  function shareProposal(dialogueId: string, messageId: string) {
    return updateMessage(dialogueId, messageId, message => {
      if (message.reply.state !== 'ready' || !message.reply.answer.proposal || message.reply.answer.proposal.shared) return message;
      const answer = message.reply.answer;
      return { ...message, reply: { state: 'ready', answer: { ...answer, proposal: { ...message.reply.answer.proposal, shared: true, publishedAt: new Date().toISOString() } } } };
    });
  }

  function readMemoryReply(ids: string[]) {
    return ids.flatMap(id => {
      const entry = privateMemory?.find(item => item.id === id && item.ownerId === data.user.id);
      return entry ? [entry.text] : [];
    });
  }

  return { dialogues, error, send, retry, resolveProposal, shareProposal, readMemoryReply };
}
export type ChatStore = ReturnType<typeof useChat>;
