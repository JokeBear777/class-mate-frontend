import { api, unwrap } from '../../shared/api/axiosInstance';
import type { SessionNoteBlock, SessionNoteBlockHistory, SessionNoteBlockType, SessionSharedNote } from './types';

export interface CreateSessionNoteBlockRequest {
  blockType: SessionNoteBlockType;
  content: string;
  afterBlockId?: number;
}

export interface UpdateSessionNoteBlockRequest {
  content: string;
  version: number;
  clientId?: string;
}

export interface SharedNoteEditingRequest {
  clientId: string;
  draftSeq: number;
}

export const sharedNoteApi = {
  async snapshot(sessionId: string | number) {
    const note = await unwrap<SessionSharedNote>(api.get(`/api/v1/sessions/${sessionId}/shared-note`));
    return normalizeSharedNote(note);
  },
  async createBlock(sessionId: string | number, request: CreateSessionNoteBlockRequest) {
    const block = await unwrap<SessionNoteBlock>(api.post(`/api/v1/sessions/${sessionId}/shared-note/blocks`, request));
    return normalizeBlock(block);
  },
  async getBlock(sessionId: string | number, blockId: string | number) {
    const block = await unwrap<SessionNoteBlock>(api.get(`/api/v1/sessions/${sessionId}/shared-note/blocks/${blockId}`));
    return normalizeBlock(block);
  },
  async updateBlock(sessionId: string | number, blockId: string | number, request: UpdateSessionNoteBlockRequest) {
    const block = await unwrap<SessionNoteBlock>(api.patch(`/api/v1/sessions/${sessionId}/shared-note/blocks/${blockId}`, request));
    return normalizeBlock(block);
  },
  async deleteBlock(sessionId: string | number, blockId: string | number) {
    await unwrap<void>(api.delete(`/api/v1/sessions/${sessionId}/shared-note/blocks/${blockId}`));
  },
  async histories(sessionId: string | number, blockId: string | number) {
    return unwrap<SessionNoteBlockHistory[]>(api.get(`/api/v1/sessions/${sessionId}/shared-note/blocks/${blockId}/histories`));
  },
  async startEditing(sessionId: string | number, blockId: string | number, body: SharedNoteEditingRequest) {
    await unwrap<void>(api.post(`/api/v1/sessions/${sessionId}/shared-note/blocks/${blockId}/editing/start`, body));
  },
  async heartbeatEditing(sessionId: string | number, blockId: string | number, body: SharedNoteEditingRequest) {
    await unwrap<void>(api.post(`/api/v1/sessions/${sessionId}/shared-note/blocks/${blockId}/editing/heartbeat`, body));
  },
  async stopEditing(sessionId: string | number, blockId: string | number, body: SharedNoteEditingRequest) {
    await unwrap<void>(api.post(`/api/v1/sessions/${sessionId}/shared-note/blocks/${blockId}/editing/stop`, body));
  },
};

export function sortNoteBlocks(blocks: SessionNoteBlock[]) {
  return [...blocks].sort((a, b) => {
    if (a.blockOrder !== b.blockOrder) {
      return a.blockOrder - b.blockOrder;
    }
    return a.blockId - b.blockId;
  });
}

function normalizeSharedNote(note: SessionSharedNote): SessionSharedNote {
  return {
    ...note,
    noteId: Number(note.noteId),
    sessionId: Number(note.sessionId),
    lectureId: Number(note.lectureId),
    documentRevision: Number(note.documentRevision ?? 0),
    blocks: sortNoteBlocks((note.blocks ?? []).map(normalizeBlock)),
  };
}

function normalizeBlock(block: SessionNoteBlock): SessionNoteBlock {
  return {
    ...block,
    blockId: Number(block.blockId),
    noteId: Number(block.noteId),
    sessionId: Number(block.sessionId),
    lectureId: Number(block.lectureId),
    blockOrder: Number(block.blockOrder ?? 0),
    version: Number(block.version ?? 0),
    content: block.content ?? '',
  };
}
