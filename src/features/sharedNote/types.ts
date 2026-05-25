export type SessionNoteBlockType = 'HEADING' | 'PARAGRAPH' | 'TODO' | 'CODE';

export interface SessionSharedNote {
  noteId: number;
  sessionId: number;
  lectureId: number;
  title: string;
  documentRevision: number;
  blocks: SessionNoteBlock[];
}

export interface SessionNoteBlock {
  blockId: number;
  noteId: number;
  sessionId: number;
  lectureId: number;
  blockOrder: number;
  blockType: SessionNoteBlockType;
  content: string;
  version: number;
  updatedByName?: string;
  updatedAt?: string;
}

export interface SessionNoteBlockHistory {
  historyId: number;
  blockId: number;
  previousContent: string | null;
  newContent: string;
  previousVersion: number;
  newVersion: number;
  editedByName: string;
  createdAt: string;
}

export type SharedNoteEventType =
  | 'DOCUMENT_BLOCK_EDITING_STARTED'
  | 'DOCUMENT_BLOCK_EDITING_HEARTBEAT'
  | 'DOCUMENT_BLOCK_EDITING_STOPPED'
  | 'DOCUMENT_BLOCK_DRAFT_CHANGED'
  | 'DOCUMENT_BLOCK_CREATED'
  | 'DOCUMENT_BLOCK_SAVED'
  | 'DOCUMENT_BLOCK_DELETED'
  | 'DOCUMENT_RESYNC_REQUIRED';

export interface RealtimeSessionNoteMessage {
  eventType: SharedNoteEventType;
  noteId?: number;
  sessionId: number;
  lectureId?: number;
  blockId?: number;
  blockOrder?: number;
  blockType?: SessionNoteBlockType;
  content?: string;
  version?: number;
  documentRevision?: number;
  draftSeq?: number;
  clientId?: string;
  editorName?: string;
  occurredAt?: string;
}

export type BlockSaveStatus = 'SAVED' | 'DIRTY' | 'SAVING' | 'CONFLICT' | 'ERROR';

export interface EditingPresenceState {
  editorName: string;
  editorClientId?: string;
  expiresAt?: number;
}

export interface SharedNoteConflictState {
  blockId: number;
  myDraftContent: string;
  requestVersion: number;
  currentVersion: number;
  currentContent: string;
  currentUpdatedByName?: string;
  currentUpdatedAt?: string;
}

export interface LocalBlockState {
  lastDraftSeq: number;
  saveStatus: BlockSaveStatus;
  isLocallyEditing: boolean;
  editingBy?: string;
  editingPresence?: EditingPresenceState;
  unsavedDraft?: string;
  conflictServerContent?: string;
  conflictServerVersion?: number;
  conflict?: SharedNoteConflictState;
  isMergingConflict?: boolean;
  copyStatus?: 'COPIED' | 'FAILED';
  errorMessage?: string;
}
