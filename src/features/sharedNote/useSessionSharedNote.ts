import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IMessage, StompSubscription } from '@stomp/stompjs';
import { ApiError } from '../../shared/api/axiosInstance';
import { tokenStorage } from '../../shared/auth/tokenStorage';
import { createStompClient, type RealtimeStatus } from '../realtime/stompClient';
import { sharedNoteApi, sortNoteBlocks } from './api';
import type { LocalBlockState, RealtimeSessionNoteMessage, SessionNoteBlock, SessionSharedNote, SharedNoteConflictState } from './types';

const DRAFT_THROTTLE_MS = 150;
const SAVE_DEBOUNCE_MS = 850;
const EDITING_HEARTBEAT_MS = 5000;
const EDITING_PRESENCE_TTL_MS = 16000;
const KNOWN_SHARED_NOTE_EVENTS = new Set<RealtimeSessionNoteMessage['eventType']>([
  'DOCUMENT_BLOCK_EDITING_STARTED',
  'DOCUMENT_BLOCK_EDITING_HEARTBEAT',
  'DOCUMENT_BLOCK_EDITING_STOPPED',
  'DOCUMENT_BLOCK_DRAFT_CHANGED',
  'DOCUMENT_BLOCK_CREATED',
  'DOCUMENT_BLOCK_SAVED',
  'DOCUMENT_BLOCK_DELETED',
  'DOCUMENT_RESYNC_REQUIRED',
]);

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
  const presenceExpiryTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const localStatesRef = useRef<Record<number, LocalBlockState>>({});
  const documentRevisionRef = useRef(0);
  const [localStates, setLocalStates] = useState<Record<number, LocalBlockState>>({});
  const [overrideEditingBlockIds, setOverrideEditingBlockIds] = useState<Set<number>>(() => new Set());
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('idle');
  const initialBlockCreationAttemptedRef = useRef(false);
  const [isCreatingInitialBlock, setIsCreatingInitialBlock] = useState(false);
  const [createdInitialBlockId, setCreatedInitialBlockId] = useState<number | null>(null);
  const [createBlockErrorMessage, setCreateBlockErrorMessage] = useState<string | null>(null);
  const [deleteBlockErrorMessage, setDeleteBlockErrorMessage] = useState<string | null>(null);

  const query = useQuery({
    queryKey: sharedNoteQueryKey(sessionId),
    queryFn: () => sharedNoteApi.snapshot(sessionId),
    enabled: Boolean(sessionId),
  });

  const note = query.data;
  const blocks = useMemo(() => sortNoteBlocks(note?.blocks ?? []), [note?.blocks]);

  useEffect(() => {
    documentRevisionRef.current = Number(note?.documentRevision ?? 0);
  }, [note?.documentRevision]);

  const setBlockState = useCallback((blockId: number, updater: (state: LocalBlockState) => LocalBlockState) => {
    setLocalStates((old) => ({
      ...old,
      [blockId]: updater(old[blockId] ?? createLocalBlockState()),
    }));
  }, []);

  const clearPresenceExpiry = useCallback((blockId: number) => {
    const timer = presenceExpiryTimersRef.current.get(blockId);
    if (timer) {
      clearTimeout(timer);
      presenceExpiryTimersRef.current.delete(blockId);
    }
  }, []);

  const schedulePresenceExpiry = useCallback(
    (blockId: number, expiresAt: number) => {
      clearPresenceExpiry(blockId);
      const delay = Math.max(expiresAt - Date.now(), 0);
      presenceExpiryTimersRef.current.set(
        blockId,
        setTimeout(() => {
          presenceExpiryTimersRef.current.delete(blockId);
          setBlockState(blockId, (state) => {
            if (state.editingPresence?.expiresAt && state.editingPresence.expiresAt > Date.now()) {
              return state;
            }
            return { ...state, editingBy: undefined, editingPresence: undefined };
          });
        }, delay),
      );
    },
    [clearPresenceExpiry, setBlockState],
  );

  const clearBlockRuntimeState = useCallback(
    (blockId: number) => {
      const pendingDraft = draftThrottleRef.current.get(blockId);
      if (pendingDraft?.timer) {
        clearTimeout(pendingDraft.timer);
      }
      draftThrottleRef.current.delete(blockId);

      const saveTimer = saveTimersRef.current.get(blockId);
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimersRef.current.delete(blockId);
      }

      const heartbeatTimer = heartbeatTimersRef.current.get(blockId);
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimersRef.current.delete(blockId);
      }

      clearPresenceExpiry(blockId);
      draftSeqRef.current.delete(blockId);
      setOverrideEditingBlockIds((old) => {
        if (!old.has(blockId)) {
          return old;
        }
        const next = new Set(old);
        next.delete(blockId);
        return next;
      });
    },
    [clearPresenceExpiry],
  );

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
      clearBlockRuntimeState(blockId);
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
    [clearBlockRuntimeState, queryClient, sessionId],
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
    [clearBlockRuntimeState, queryClient, sessionId, setBlockState, updateCachedBlock],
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
          conflict: undefined,
          isMergingConflict: false,
          copyStatus: undefined,
          errorMessage: undefined,
        }));
      } catch (error) {
        const isConflict = error instanceof ApiError && error.status === 409;
        if (isConflict) {
          const conflict = toSharedNoteConflictState(error, blockId, attemptedContent, current.version);
          if (conflict) {
            updateCachedBlock({
              ...current,
              content: conflict.currentContent,
              version: conflict.currentVersion,
              updatedByName: conflict.currentUpdatedByName ?? current.updatedByName,
              updatedAt: conflict.currentUpdatedAt ?? current.updatedAt,
            });
            setBlockState(blockId, (state) => ({
              ...state,
              saveStatus: 'CONFLICT',
              unsavedDraft: attemptedContent,
              conflictServerContent: conflict.currentContent,
              conflictServerVersion: conflict.currentVersion,
              conflict,
              isMergingConflict: false,
              errorMessage: '다른 사용자가 먼저 저장했습니다.',
            }));
            return;
          }

          try {
            const latest = await sharedNoteApi.getBlock(sessionId, blockId);
            updateCachedBlock(latest);
            const fallbackConflict: SharedNoteConflictState = {
              blockId,
              myDraftContent: attemptedContent,
              requestVersion: current.version,
              currentVersion: latest.version,
              currentContent: latest.content,
              currentUpdatedByName: latest.updatedByName,
              currentUpdatedAt: latest.updatedAt,
            };
            setBlockState(blockId, (state) => ({
              ...state,
              saveStatus: 'CONFLICT',
              unsavedDraft: attemptedContent,
              conflictServerContent: latest.content,
              conflictServerVersion: latest.version,
              conflict: fallbackConflict,
              isMergingConflict: false,
              errorMessage: error.message,
            }));
            return;
          } catch (fallbackError) {
            console.warn('[SharedNote] conflict block refresh failed', fallbackError);
          }
        }

        if (error instanceof ApiError && error.status === 404) {
          clearBlockRuntimeState(blockId);
          void queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) });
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
      if (!KNOWN_SHARED_NOTE_EVENTS.has(event.eventType)) {
        void queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) });
        return;
      }

      if (
        typeof event.documentRevision === 'number' &&
        documentRevisionRef.current > 0 &&
        event.documentRevision > documentRevisionRef.current + 1
      ) {
        void queryClient.invalidateQueries({ queryKey: sharedNoteQueryKey(sessionId) });
        return;
      }
      if (typeof event.documentRevision === 'number') {
        documentRevisionRef.current = Math.max(documentRevisionRef.current, event.documentRevision);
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
          const editorName = event.editorName || '다른 사용자';
          const expiresAt = Date.now() + EDITING_PRESENCE_TTL_MS;
          setBlockState(blockId, (state) => ({
            ...state,
            editingBy: editorName,
            editingPresence: {
              editorName,
              editorClientId: event.clientId,
              expiresAt,
            },
          }));
          schedulePresenceExpiry(blockId, expiresAt);
        }
        return;
      }

      if (event.eventType === 'DOCUMENT_BLOCK_EDITING_STOPPED' && blockId) {
        if (event.clientId !== clientIdRef.current) {
          clearPresenceExpiry(blockId);
          setBlockState(blockId, (state) => ({ ...state, editingBy: undefined, editingPresence: undefined }));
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
        const localState = localStatesRef.current[blockId];
        const hasPendingLocalDraft =
          event.clientId !== clientIdRef.current &&
          (localState?.saveStatus === 'DIRTY' || localState?.saveStatus === 'SAVING') &&
          typeof (localState.unsavedDraft ?? current.content) === 'string';
        if (hasPendingLocalDraft) {
          const saveTimer = saveTimersRef.current.get(blockId);
          if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimersRef.current.delete(blockId);
          }
          const conflict: SharedNoteConflictState = {
            blockId,
            myDraftContent: localState?.unsavedDraft ?? current.content,
            requestVersion: current.version,
            currentVersion: event.version,
            currentContent: event.content ?? current.content,
            currentUpdatedAt: event.occurredAt,
          };
          updateCachedBlock({
            ...current,
            content: conflict.currentContent,
            version: conflict.currentVersion,
            updatedAt: conflict.currentUpdatedAt ?? current.updatedAt,
          });
          setBlockState(blockId, (state) => ({
            ...state,
            saveStatus: 'CONFLICT',
            unsavedDraft: conflict.myDraftContent,
            conflictServerContent: conflict.currentContent,
            conflictServerVersion: conflict.currentVersion,
            conflict,
            isMergingConflict: false,
            errorMessage: '다른 사용자가 먼저 저장했습니다.',
          }));
          return;
        }
        if (event.version > current.version + 1) {
          void refetchBlock(blockId);
          return;
        }
        updateCachedBlock({ ...current, content: event.content ?? current.content, version: event.version, updatedAt: event.occurredAt ?? current.updatedAt });
      }
    },
    [
      clearPresenceExpiry,
      queryClient,
      refetchBlock,
      removeCachedBlock,
      schedulePresenceExpiry,
      sessionId,
      setBlockState,
      updateCachedBlock,
      updateBlockContent,
    ],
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
      setCreateBlockErrorMessage('문단을 추가하지 못했습니다. 잠시 후 다시 시도해주세요.');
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
    setDeleteBlockErrorMessage(null);
    setOverrideEditingBlockIds(new Set());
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
        setCreateBlockErrorMessage('문단을 추가하지 못했습니다. 잠시 후 다시 시도해주세요.');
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
    const presenceExpiryTimers = presenceExpiryTimersRef.current;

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
      clearAllTimers(draftTimers, saveTimers, heartbeatTimers, presenceExpiryTimers);
      void stompClientRef.current?.deactivate();
      stompClientRef.current = null;
    };
  }, [handleRealtimeEvent, queryClient, sessionId]);

  const deleteBlockMutation = useMutation({
    mutationFn: (blockId: number) => sharedNoteApi.deleteBlock(sessionId, blockId).then(() => blockId),
    onMutate: () => {
      setDeleteBlockErrorMessage(null);
    },
    onSuccess: (blockId) => removeCachedBlock(blockId),
    onError: (error) => {
      console.warn('[SharedNote] paragraph block deletion failed', { sessionId, error });
      setDeleteBlockErrorMessage('문단을 삭제하지 못했습니다. 잠시 후 다시 시도해주세요.');
    },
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
      conflictServerContent: state.isMergingConflict ? state.conflictServerContent : undefined,
      conflictServerVersion: state.isMergingConflict ? state.conflictServerVersion : undefined,
      conflict: state.isMergingConflict ? state.conflict : undefined,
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
      conflictServerContent: state.isMergingConflict ? state.conflictServerContent : undefined,
      conflictServerVersion: state.isMergingConflict ? state.conflictServerVersion : undefined,
      conflict: state.isMergingConflict ? state.conflict : undefined,
      errorMessage: undefined,
    }));
    scheduleSave(blockId);
  }

  function acceptServerVersion(blockId: number) {
    const state = localStates[blockId];
    const conflict = state?.conflict;
    if (!conflict) {
      return;
    }
    queryClient.setQueryData<SessionSharedNote>(sharedNoteQueryKey(sessionId), (old) => {
      if (!old) {
        return old;
      }
      return {
        ...old,
        blocks: old.blocks.map((block) =>
          block.blockId === blockId
            ? {
                ...block,
                content: conflict.currentContent,
                version: conflict.currentVersion,
                updatedByName: conflict.currentUpdatedByName ?? block.updatedByName,
                updatedAt: conflict.currentUpdatedAt ?? block.updatedAt,
              }
            : block,
        ),
      };
    });
    setBlockState(blockId, (current) => ({
      ...current,
      saveStatus: 'SAVED',
      unsavedDraft: undefined,
      conflictServerContent: undefined,
      conflictServerVersion: undefined,
      conflict: undefined,
      isMergingConflict: false,
      copyStatus: undefined,
      errorMessage: undefined,
    }));
  }

  function startManualMerge(blockId: number) {
    const conflict = localStates[blockId]?.conflict;
    if (!conflict) {
      return;
    }
    queryClient.setQueryData<SessionSharedNote>(sharedNoteQueryKey(sessionId), (old) => {
      if (!old) {
        return old;
      }
      return {
        ...old,
        blocks: old.blocks.map((block) =>
          block.blockId === blockId
            ? {
                ...block,
                content: conflict.currentContent,
                version: conflict.currentVersion,
                updatedByName: conflict.currentUpdatedByName ?? block.updatedByName,
                updatedAt: conflict.currentUpdatedAt ?? block.updatedAt,
              }
            : block,
        ),
      };
    });
    setBlockState(blockId, (state) => ({
      ...state,
      saveStatus: 'CONFLICT',
      unsavedDraft: conflict.myDraftContent,
      conflictServerContent: conflict.currentContent,
      conflictServerVersion: conflict.currentVersion,
      conflict,
      isMergingConflict: true,
      errorMessage: '서버 최신 내용을 기준으로 직접 합치는 중입니다.',
    }));
  }

  async function copyMyDraft(blockId: number) {
    const conflict = localStates[blockId]?.conflict;
    if (!conflict) {
      return;
    }
    try {
      await navigator.clipboard.writeText(conflict.myDraftContent);
      setBlockState(blockId, (state) => ({ ...state, copyStatus: 'COPIED' }));
    } catch (error) {
      console.warn('[SharedNote] copy conflict draft failed', { blockId, error });
      setBlockState(blockId, (state) => ({ ...state, copyStatus: 'FAILED' }));
    }
  }

  function overrideEditingWarning(blockId: number) {
    setOverrideEditingBlockIds((old) => {
      if (old.has(blockId)) {
        return old;
      }
      const next = new Set(old);
      next.add(blockId);
      return next;
    });
  }

  return {
    note,
    blocks,
    query,
    localStates,
    overrideEditingBlockIds,
    realtimeStatus,
    createBlock: () => createBlockMutation.mutate(),
    isCreatingBlock: createBlockMutation.isPending,
    isCreatingInitialBlock,
    createdInitialBlockId,
    createBlockErrorMessage,
    deleteBlockErrorMessage,
    deleteBlock: (blockId: number) => deleteBlockMutation.mutate(blockId),
    isDeletingBlock: deleteBlockMutation.isPending,
    changeBlockContent,
    startEditing,
    stopEditing,
    retryUnsavedDraft,
    acceptServerVersion,
    copyMyDraft,
    startManualMerge,
    overrideEditingWarning,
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
  presenceExpiryTimers: Map<number, ReturnType<typeof setTimeout>>,
) {
  draftTimers.forEach((entry) => {
    if (entry.timer) {
      clearTimeout(entry.timer);
    }
  });
  saveTimers.forEach((timer) => clearTimeout(timer));
  heartbeatTimers.forEach((timer) => clearInterval(timer));
  presenceExpiryTimers.forEach((timer) => clearTimeout(timer));
  draftTimers.clear();
  saveTimers.clear();
  heartbeatTimers.clear();
  presenceExpiryTimers.clear();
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

function toSharedNoteConflictState(
  error: ApiError,
  blockId: number,
  myDraftContent: string,
  fallbackRequestVersion: number,
): SharedNoteConflictState | null {
  const payload = unwrapRecord(error.payload, ['data', 'payload', 'error']);
  if (!payload) {
    return null;
  }

  const currentVersion = toOptionalNumber(payload.currentVersion);
  const currentContent = typeof payload.currentContent === 'string' ? payload.currentContent : undefined;
  if (typeof currentVersion !== 'number' || currentContent === undefined) {
    return null;
  }

  return {
    blockId: toOptionalNumber(payload.blockId) ?? blockId,
    myDraftContent,
    requestVersion: toOptionalNumber(payload.requestVersion) ?? fallbackRequestVersion,
    currentVersion,
    currentContent,
    currentUpdatedByName: typeof payload.currentUpdatedByName === 'string' ? payload.currentUpdatedByName : undefined,
    currentUpdatedAt: typeof payload.currentUpdatedAt === 'string' ? payload.currentUpdatedAt : undefined,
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
