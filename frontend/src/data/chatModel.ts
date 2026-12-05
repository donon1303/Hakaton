export type ChatIntent = 'recommendation' | 'changes' | 'requirements' | 'agent';
export interface ChatContext {
  taskId?: string;
  document?: { taskId: string; documentId: string };
}
export type ChatReference =
  | { type: 'project-material'; materialId: string; label: string }
  | { type: 'task' | 'criteria' | 'agent' | 'decision'; taskId: string; label: string }
  | { type: 'document'; taskId: string; documentId: string; label: string };

export type ChatBlock =
  | { kind: 'heading' | 'text' | 'strong' | 'code'; text: string }
  | { kind: 'list'; items: string[] };

export interface ChatProposal {
  title: string;
  reason: string;
  current: string;
  proposed: string;
  status: 'pending' | 'accepted' | 'rejected';
  shared?: boolean;
  publishedAt?: string;
  resolvedAt?: string;
}

export interface ChatAnswer {
  blocks: ChatBlock[];
  // Resolve from active private memory when displayed, without storing copies of the entry text.
  privateMemoryIds?: string[];
  sources?: ChatReference[];
  actions?: ChatReference[];
  proposal?: ChatProposal;
}

export interface ChatMessage {
  id: string;
  text: string;
  intent?: ChatIntent;
  context: ChatContext;
  reply:
    | { state: 'pending' | 'error' }
    | { state: 'ready'; answer: ChatAnswer };
}

export interface ChatDialogue {
  id: string;
  title: string;
  updatedAt: string;
  context: ChatContext;
  messages: ChatMessage[];
}
