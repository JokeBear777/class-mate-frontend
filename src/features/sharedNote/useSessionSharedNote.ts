import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IMessage, StompSubscription } from '@stomp/stompjs';
import { ApiError } from '../../shared/api/axiosInstance';
import { tokenStorage } from '../../shared/auth/tokenStorage';
import { createStompClient, type RealtimeStatus } from '../realtime/stompClient';
import { sharedNoteApi, sortNoteBlocks } from './api';
import type { LocalBlockState, RealtimeSessionNoteMessage, SessionNoteBlock, SessionSharedNote } from './types';

const DRAFT_THROTTLE_MS = 150;
const SAVE_DEBOUNCE_MS = 850;
const EDITING_HEARTBEAT_MS = 5000;

interface PendingDraft {
  timer: ReturnType<typeof setTimeout> | null;
  payload: RealtimeSessionNoteMessage | null;
}

export function useSessionSharedNote(sessionId: string) {
  const queryClient = useQueryClient();
  const clientIdRef = useRef(getClientId());
  const stompClientRef = useRef<Awaited<ReturnType<typeof createStompClient>>['client'] | null>(null);
  const draftSeqRef = useRef<Map<number, number>>(new Map());
  const draftThrottleRef = useRef<Map<number, PendingDraft>>(new Map());
  const saveTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const heartbeatTimersRef = useRef<Map<number, ReturnType<typeof setInterval>>>(new Map());
  const localStatesRef = useRef<Record<number, LocalBlockState>>({});
  const [localStates, setLocalStates] = useState<Record<number, LocalBlockState>>({});
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('idle');
  const initialBlockCreationAttemptedRef = useRef(false);
  const [isCreatingInitialBlock, setIsCreatingInitialBlock] = useState(false);
  const [createdInitialBlockId, setCreatedInitialBlockId] = useState<number | null>(null);
  const [createBlockErrorMessage, setCreateBlockErrorMessage] = useState<string | null>(null);

  const query = useQuery({
    queryKey: sharedNoteQueryKey(sessionId),
    queryFn: () => sharedNoteApi.snapshot(sessionId),
    enabled: Boolean(sessionId),
  });

  const note = query.data;
  const blocks = useMemo(() => sortNoteBlocks(note?.blocks ?? []), [note?.blocks]);

  const setBlockState = useCallback((blockId: number, updater: (state: LocalBlockState) => LocalBlockState) => {
    setLocalStates((old) => ({
      ...old,
      [blockId]: updater(old[blockId] ?? createLocalBlockState()),
    }));
  }, []);

  const updateCachedBlock = useCallback(
    (block: SessionNoteBlock) => {
      queryClient.setQueryData<SessionSharedNote>(sharedNoteQueryKey(sessionId), (old) => {
        if (!old) {
          return old;
        }
        const index = old.blocks.findIndex((item) => item.blockId === block.blockId);
        const nextBlocks = index >= 0 ? [...old.blocks] : [...old.blocks, block];
        if (index >= 0) {
          nextBlocks[index] = { ...nextBlocks[index], ...block };
        }
        return { ...old, blocks: sortNoteBlocks(nextBlocks) };
      });
    },
    [queryClient, sessionId],
  );

  const removeCachedBlock = useCallback(
    (blockId: number) => {
      queryClient.setQueryData<SessionSharedNote>(sharedNoteQueryKey(sessionId), (old) => {
        if (!old) {
          return old;
        }
        return { ...old, blocks: old.blocks.filter((block) => block.blockId !== blockId) };
      });
      setLocalStates((old) => {
        const next = { ...old };
        delete next[blockId];
        return next;
      });
    },
    [queryClient, sessionId],
  );

  const updateBlockContent = useCallback(
    (blockId: number, content: string) => {
      queryClient.setQueryData<SessionSharedNote>(sharedNoteQueryKey(sessionId), (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          blocks: old.blocks.map((block) => (block.blockId === blockId ? { ...block, content } : block)),
        };
      });
    },
    [queryClient, sessionId],
  );

  const refetchBlock = useCallback(
    async (blockId: number) => {
      try {
        const block = await sharedNoteApi.getBlock(sessionId, blockId);
        updateCachedBlock(block);
        setBlockState(blockId, (state) => ({
          ...state,
          saveStatus: state.saveStatus === 'CONFLICT' ? 'CONFLICT' : 'SAVED',
          errorMessage: undefined,
        }));
      } catch (error) {
        console.warn('[WS] shared-note block refetch failed', { sessionId, blockId, error });
        void queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) });
      }
    },
    [queryClient, sessionId, setBlockState, updateCachedBlock],
  );

  const publish = useCallback(
    (event: RealtimeSessionNoteMessage, destination?: string) => {
      const client = stompClientRef.current;
      if (!client?.connected || !sessionId) {
        return;
      }
      client.publish({
        destination: destination ?? `/app/sessions/${sessionId}/shared-note`,
        body: JSON.stringify(event),
      });
    },
    [sessionId],
  );

  const publishDraft = useCallback(
    (payload: RealtimeSessionNoteMessage) => {
      if (!payload.blockId) {
        return;
      }

      const pending = draftThrottleRef.current.get(payload.blockId) ?? { timer: null, payload: null };
      if (!pending.timer) {
        publish(payload, `/app/sessions/${sessionId}/shared-note/draft`);
        pending.timer = setTimeout(() => {
          const current = draftThrottleRef.current.get(payload.blockId ?? 0);
          if (current?.payload) {
            publish(current.payload, `/app/sessions/${sessionId}/shared-note/draft`);
          }
          draftThrottleRef.current.delete(payload.blockId ?? 0);
        }, DRAFT_THROTTLE_MS);
        draftThrottleRef.current.set(payload.blockId, pending);
        return;
      }

      pending.payload = payload;
      draftThrottleRef.current.set(payload.blockId, pending);
    },
    [publish, sessionId],
  );

  const saveBlock = useCallback(
    async (blockId: number) => {
      const current = queryClient
        .getQueryData<SessionSharedNote>(sharedNoteQueryKey(sessionId))
        ?.blocks.find((block) => block.blockId === blockId);
      if (!current) {
        return;
      }

      const attemptedContent = current.content;
      setBlockState(blockId, (state) => ({ ...state, saveStatus: 'SAVING', errorMessage: undefined }));

      try {
        const saved = await sharedNoteApi.updateBlock(sessionId, blockId, {
          content: attemptedContent,
          version: current.version,
          clientId: clientIdRef.current,
        });
        updateCachedBlock(saved);
        setBlockState(blockId, (state) => ({
          ...state,
          saveStatus: 'SAVED',
          unsavedDraft: undefined,
          conflictServerContent: undefined,
          conflictServerVersion: undefined,
          errorMessage: undefined,
        }));
      } catch (error) {
        const isConflict = error instanceof ApiError && error.status === 409;
        if (isConflict) {
          try {
            const latest = await sharedNoteApi.getBlock(sessionId, blockId);
            updateCachedBlock(latest);
            setBlockState(blockId, (state) => ({
              ...state,
              saveStatus: 'CONFLICT',
              unsavedDraft: attemptedContent,
              conflictServerContent: latest.content,
              conflictServerVersion: latest.version,
              errorMessage: error.message,
            }));
            return;
          } catch (fallbackError) {
            console.warn('[SharedNote] conflict block refresh failed', fallbackError);
          }
        }

        setBlockState(blockId, (state) => ({
          ...state,
          saveStatus: isConflict ? 'CONFLICT' : 'ERROR',
          unsavedDraft: attemptedContent,
          errorMessage: error instanceof Error ? error.message : '저장에 실패했습니다.',
        }));
      }
    },
    [queryClient, sessionId, setBlockState, updateCachedBlock],
  );

  const scheduleSave = useCallback(
    (blockId: number) => {
      const existing = saveTimersRef.current.get(blockId);
      if (existing) {
        clearTimeout(existing);
      }
      saveTimersRef.current.set(
        blockId,
        setTimeout(() => {
          saveTimersRef.current.delete(blockId);
          void saveBlock(blockId);
        }, SAVE_DEBOUNCE_MS),
      );
    },
    [saveBlock],
  );

  const handleRealtimeEvent = useCallback(
    (event: RealtimeSessionNoteMessage) => {
      if (!event?.eventType) {
        return;
      }
      const blockId = typeof event.blockId === 'number' ? event.blockId : undefined;

      if (event.eventType === 'DOCUMENT_RESYNC_REQUIRED') {
        void queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) });
        return;
      }

      if (event.clientId === clientIdRef.current && event.eventType === 'DOCUMENT_BLOCK_DRAFT_CHANGED') {
        return;
      }

      if (event.eventType === 'DOCUMENT_BLOCK_DRAFT_CHANGED' && blockId && typeof event.content === 'string') {
        const draftSeq = typeof event.draftSeq === 'number' ? event.draftSeq : 0;
        const previousSeq = localStatesRef.current[blockId]?.lastDraftSeq ?? 0;
        if (draftSeq <= previousSeq) {
          return;
        }
        updateBlockContent(blockId, event.content);
        setBlockState(blockId, (state) => ({
          ...state,
          lastDraftSeq: draftSeq,
          editingBy: event.editorName || state.editingBy,
        }));
        return;
      }

      if ((event.eventType === 'DOCUMENT_BLOCK_EDITING_STARTED' || event.eventType === 'DOCUMENT_BLOCK_EDITING_HEARTBEAT') && blockId) {
        if (event.clientId !== clientIdRef.current) {
          setBlockState(blockId, (state) => ({ ...state, editingBy: event.editorName || '다른 사용자' }));
        }
        return;
      }

      if (event.eventType === 'DOCUMENT_BLOCK_EDITING_STOPPED' && blockId) {
        if (event.clientId !== clientIdRef.current) {
          setBlockState(blockId, (state) => ({ ...state, editingBy: undefined }));
        }
        return;
      }

      if (event.eventType === 'DOCUMENT_BLOCK_CREATED') {
        if (toBlockFromEvent(event)) {
          updateCachedBlock(toBlockFromEvent(event) as SessionNoteBlock);
          return;
        }
        void queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) });
        return;
      }

      if (event.eventType === 'DOCUMENT_BLOCK_DELETED' && blockId) {
        removeCachedBlock(blockId);
        return;
      }

      if (event.eventType === 'DOCUMENT_BLOCK_SAVED' && blockId && typeof event.version === 'number') {
        const current = queryClient
          .getQueryData<SessionSharedNote>(sharedNoteQueryKey(sessionId))
          ?.blocks.find((block) => block.blockId === blockId);
        if (!current) {
          void refetchBlock(blockId);
          return;
        }
        if (event.version <= current.version) {
          return;
        }
        if (event.version > current.version + 1) {
          void refetchBlock(blockId);
          return;
        }
        updateCachedBlock({ ...current, content: event.content ?? current.content, version: event.version, updatedAt: event.occurredAt ?? current.updatedAt });
      }
    },
    [queryClient, refetchBlock, removeCachedBlock, sessionId, setBlockState, updateCachedBlock, updateBlockContent],
  );

  const createBlockMutation = useMutation({
    mutationFn: () => sharedNoteApi.createBlock(sessionId, { blockType: 'PARAGRAPH', content: '' }),
    onMutate: () => {
      setCreateBlockErrorMessage(null);
    },
    onSuccess: (block) => {
      updateCachedBlock(block);
    },
    onError: (error) => {
      console.warn('[SharedNote] paragraph block creation failed', { sessionId, error });
      setCreateBlockErrorMessage('문단을 생성하지 못했습니다. 잠시 후 다시 시도해주세요.');
    },
  });

  useEffect(() => {
    localStatesRef.current = localStates;
  }, [localStates]);

  useEffect(() => {
    initialBlockCreationAttemptedRef.current = false;
    setIsCreatingInitialBlock(false);
    setCreatedInitialBlockId(null);
    setCreateBlockErrorMessage(null);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !query.isSuccess || blocks.length > 0 || initialBlockCreationAttemptedRef.current) {
      return;
    }

    let disposed = false;
    initialBlockCreationAttemptedRef.current = true;
    setIsCreatingInitialBlock(true);
    setCreateBlockErrorMessage(null);

    sharedNoteApi
      .createBlock(sessionId, { blockType: 'PARAGRAPH', content: '' })
      .then((block) => {
        if (disposed) {
          return;
        }
        updateCachedBlock(block);
        setCreatedInitialBlockId(block.blockId);
      })
      .catch((error) => {
        if (disposed) {
          return;
        }
        console.warn('[SharedNote] initial paragraph block creation failed', { sessionId, error });
        setCreateBlockErrorMessage('문단을 생성하지 못했습니다. 잠시 후 다시 시도해주세요.');
      })
      .finally(() => {
        if (!disposed) {
          setIsCreatingInitialBlock(false);
        }
      });

    return () => {
      disposed = true;
    };
  }, [blocks.length, query.isSuccess, sessionId, updateCachedBlock]);

  useEffect(() => {
    setLocalStates((old) => {
      const next = { ...old };
      for (const block of blocks) {
        next[block.blockId] = next[block.blockId] ?? createLocalBlockState();
      }
      for (const blockId of Object.keys(next).map(Number)) {
        if (!blocks.some((block) => block.blockId === blockId)) {
          delete next[blockId];
        }
      }
      return next;
    });
  }, [blocks]);

  useEffect(() => {
    if (!sessionId || !tokenStorage.getToken()) {
      setRealtimeStatus('idle');
      return;
    }

    let disposed = false;
    let subscription: StompSubscription | undefined;
    const draftTimers = draftThrottleRef.current;
    const saveTimers = saveTimersRef.current;
    const heartbeatTimers = heartbeatTimersRef.current;

    setRealtimeStatus('connecting');
    createStompClient(
      (_topic: string, message: IMessage) => {
        const event = toRealtimeEvent(message.body);
        if (event) {
          handleRealtimeEvent(event);
        }
      },
      setRealtimeStatus,
      (error) => console.warn('[SharedNote] websocket error', error),
    )
      .then(({ client, subscribe }) => {
        if (disposed) {
          void client.deactivate();
          return;
        }
        stompClientRef.current = client;
        client.onConnect = () => {
          setRealtimeStatus('connected');
          subscription?.unsubscribe();
          subscription = subscribe(`/topic/sessions/${sessionId}/shared-note`);
          void queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) });
        };
        client.activate();
      })
      .catch((error) => {
        setRealtimeStatus('error');
        console.warn('[SharedNote] websocket connect failed', error);
      });

    return () => {
      disposed = true;
      subscription?.unsubscribe();
      clearAllTimers(draftTimers, saveTimers, heartbeatTimers);
      void stompClientRef.current?.deactivate();
      stompClientRef.current = null;
    };
  }, [handleRealtimeEvent, queryClient, sessionId]);

  const deleteBlockMutation = useMutation({
    mutationFn: (blockId: number) => sharedNoteApi.deleteBlock(sessionId, blockId).then(() => blockId),
    onSuccess: (blockId) => removeCachedBlock(blockId),
  });

  function changeBlockContent(blockId: number, content: string) {
    updateBlockContent(blockId, content);
    const draftSeq = (draftSeqRef.current.get(blockId) ?? 0) + 1;
    draftSeqRef.current.set(blockId, draftSeq);
    setBlockState(blockId, (state) => ({
      ...state,
      saveStatus: 'DIRTY',
      unsavedDraft: content,
      errorMessage: undefined,
      conflictServerContent: undefined,
      conflictServerVersion: undefined,
    }));
    publishDraft({
      eventType: 'DOCUMENT_BLOCK_DRAFT_CHANGED',
      sessionId: Number(sessionId),
      blockId,
      content,
      draftSeq,
      clientId: clientIdRef.current,
    });
    scheduleSave(blockId);
  }

  function startEditing(blockId: number) {
    setBlockState(blockId, (state) => ({ ...state, isLocallyEditing: true }));
    const draftSeq = draftSeqRef.current.get(blockId) ?? 0;
    void sharedNoteApi
      .startEditing(sessionId, blockId, {
        clientId: clientIdRef.current,
        draftSeq,
      })
      .catch((error) => {
        console.warn('[SharedNote] editing start failed', { sessionId, blockId, error });
      });
    if (!heartbeatTimersRef.current.has(blockId)) {
      heartbeatTimersRef.current.set(
        blockId,
        setInterval(() => {
          void sharedNoteApi
            .heartbeatEditing(sessionId, blockId, {
              clientId: clientIdRef.current,
              draftSeq: draftSeqRef.current.get(blockId) ?? 0,
            })
            .catch((error) => {
              console.warn('[SharedNote] editing heartbeat failed', { sessionId, blockId, error });
            });
        }, EDITING_HEARTBEAT_MS),
      );
    }
  }

  function stopEditing(blockId: number) {
    setBlockState(blockId, (state) => ({ ...state, isLocallyEditing: false }));
    const timer = heartbeatTimersRef.current.get(blockId);
    if (timer) {
      clearInterval(timer);
      heartbeatTimersRef.current.delete(blockId);
    }
    void sharedNoteApi
      .stopEditing(sessionId, blockId, {
        clientId: clientIdRef.current,
        draftSeq: draftSeqRef.current.get(blockId) ?? 0,
      })
      .catch((error) => {
        console.warn('[SharedNote] editing stop failed', { sessionId, blockId, error });
      });
  }

  function retryUnsavedDraft(blockId: number) {
    const state = localStates[blockId];
    if (!state?.unsavedDraft) {
      return;
    }
    updateBlockContent(blockId, state.unsavedDraft);
    setBlockState(blockId, (current) => ({
      ...current,
      saveStatus: 'DIRTY',
      conflictServerContent: undefined,
      conflictServerVersion: undefined,
      errorMessage: undefined,
    }));
    scheduleSave(blockId);
  }

  function acceptServerVersion(blockId: number) {
    const state = localStates[blockId];
    if (!state?.conflictServerContent) {
      return;
    }
    updateBlockContent(blockId, state.conflictServerContent);
    setBlockState(blockId, (current) => ({
      ...current,
      saveStatus: 'SAVED',
      unsavedDraft: undefined,
      conflictServerContent: undefined,
      conflictServerVersion: undefined,
      errorMessage: undefined,
    }));
  }

  return {
    note,
    blocks,
    query,
    localStates,
    realtimeStatus,
    createBlock: () => createBlockMutation.mutate(),
    isCreatingBlock: createBlockMutation.isPending,
    isCreatingInitialBlock,
    createdInitialBlockId,
    createBlockErrorMessage,
    deleteBlock: (blockId: number) => deleteBlockMutation.mutate(blockId),
    isDeletingBlock: deleteBlockMutation.isPending,
    changeBlockContent,
    startEditing,
    stopEditing,
    retryUnsavedDraft,
    acceptServerVersion,
    refetchSnapshot: () => queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) }),
  };
}

export function sharedNoteQueryKey(sessionId: string) {
  return ['sharedNote', sessionId] as const;
}

function createLocalBlockState(): LocalBlockState {
  return {
    lastDraftSeq: 0,
    saveStatus: 'SAVED',
    isLocallyEditing: false,
  };
}

function getClientId() {
  const key = 'classMate.sharedNote.clientId';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) {
      return existing;
    }
    const created = crypto.randomUUID();
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `client-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  }
}

function clearAllTimers(
  draftTimers: Map<number, PendingDraft>,
  saveTimers: Map<number, ReturnType<typeof setTimeout>>,
  heartbeatTimers: Map<number, ReturnType<typeof setInterval>>,
) {
  draftTimers.forEach((entry) => {
    if (entry.timer) {
      clearTimeout(entry.timer);
    }
  });
  saveTimers.forEach((timer) => clearTimeout(timer));
  heartbeatTimers.forEach((timer) => clearInterval(timer));
  draftTimers.clear();
  saveTimers.clear();
  heartbeatTimers.clear();
}

function toRealtimeEvent(body: string): RealtimeSessionNoteMessage | null {
  if (!body) {
    return null;
  }

  try {
    const parsed = JSON.parse(body) as unknown;
    const value = unwrapRecord(parsed, ['data', 'payload', 'message', 'event']);
    if (!value || typeof value.eventType !== 'string') {
      return null;
    }
    return {
      ...value,
      eventType: value.eventType as RealtimeSessionNoteMessage['eventType'],
      sessionId: toNumber(value.sessionId) ?? 0,
      noteId: toOptionalNumber(value.noteId),
      lectureId: toOptionalNumber(value.lectureId),
      blockId: toOptionalNumber(value.blockId),
      blockOrder: toOptionalNumber(value.blockOrder),
      version: toOptionalNumber(value.version),
      documentRevision: toOptionalNumber(value.documentRevision),
      draftSeq: toOptionalNumber(value.draftSeq),
      content: typeof value.content === 'string' ? value.content : undefined,
      clientId: typeof value.clientId === 'string' ? value.clientId : undefined,
      editorName: typeof value.editorName === 'string' ? value.editorName : undefined,
      occurredAt: typeof value.occurredAt === 'string' ? value.occurredAt : undefined,
    };
  } catch {
    return null;
  }
}

function toBlockFromEvent(event: RealtimeSessionNoteMessage): SessionNoteBlock | null {
  if (
    typeof event.noteId !== 'number' ||
    typeof event.sessionId !== 'number' ||
    typeof event.lectureId !== 'number' ||
    typeof event.blockId !== 'number' ||
    typeof event.blockOrder !== 'number' ||
    !event.blockType
  ) {
    return null;
  }
  return {
    noteId: event.noteId,
    sessionId: event.sessionId,
    lectureId: event.lectureId,
    blockId: event.blockId,
    blockOrder: event.blockOrder,
    blockType: event.blockType,
    content: event.content ?? '',
    version: event.version ?? 0,
    updatedAt: event.occurredAt,
  };
}

function unwrapRecord(payload: unknown, keys: string[]): Record<string, unknown> | null {
  if (!isRecord(payload)) {
    return null;
  }
  for (const key of keys) {
    const nested = payload[key];
    if (isRecord(nested)) {
      return nested;
    }
  }
  return payload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toNumber(value: unknown): number | null {
  const numberValue = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(numberValue) ? numberValue : null;
}

function toOptionalNumber(value: unknown): number | undefined {
  return toNumber(value) ?? undefined;
}
