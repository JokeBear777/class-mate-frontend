import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { chatApi, sortChatMessages } from '../chat/api';
import type { ChatMessage } from '../chat/types';
import type { FeedbackSummary, FeedbackType } from '../feedback/types';
import type { Question } from '../question/types';
import { tokenStorage } from '../../shared/auth/tokenStorage';
import { createStompClient, type RealtimeStatus } from './stompClient';

const CHAT_SNAPSHOT_LIMIT = 50;
const GAP_RECOVERY_DELAY_MS = 80;
const MAX_CATCH_UP_RANGE = 200;

interface ChatSyncState {
  lastAppliedRoomSeq: number;
  seenMessageIds: Set<number>;
  seenRoomSeqs: Set<number>;
  pendingBuffer: Map<number, ChatMessage>;
  gapRecoveryTimer: ReturnType<typeof setTimeout> | null;
  recovering: boolean;
}

export function useSessionRealtime(sessionId?: string | null) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RealtimeStatus>('idle');
  const chatSyncRef = useRef<ChatSyncState>(createChatSyncState());
  const seenFeedbackIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const normalizedSessionId = sessionId?.trim();
    chatSyncRef.current = createChatSyncState();
    seenFeedbackIdsRef.current = new Set();

    if (!normalizedSessionId) {
      setStatus('idle');
      console.warn('[WS] skipped: sessionId is missing', sessionId);
      return;
    }

    const accessToken = tokenStorage.getToken();
    if (!accessToken) {
      setStatus('idle');
      console.warn('[WS] skipped: accessToken is missing', normalizedSessionId);
      return;
    }

    let disposed = false;
    let deactivate: (() => void) | undefined;

    setStatus('connecting');
    console.log('[WS] connecting', normalizedSessionId);
    createStompClient(
      (topic, message) => {
        const payload = parseMessagePayload(message.body);

        if (topic.includes('/questions')) {
          handleQuestionEvent(queryClient, normalizedSessionId, payload);
          return;
        }
        if (topic.includes('/feedback')) {
          handleFeedbackEvent(queryClient, normalizedSessionId, payload, seenFeedbackIdsRef.current);
          return;
        }
        if (topic.includes('/alerts')) {
          console.log('[WS] ALERT message received', payload);
          queryClient.invalidateQueries({ queryKey: ['dashboard', normalizedSessionId] });
          queryClient.invalidateQueries({ queryKey: ['notifications', normalizedSessionId] });
          return;
        }
        if (topic.includes('/chat')) {
          const chatMessage = toChatMessage(payload);
          if (!chatMessage) {
            console.warn('[WS] ignored malformed chat message', payload);
            return;
          }
          handleRealtimeChatMessage(queryClient, normalizedSessionId, chatSyncRef.current, chatMessage);
        }
      },
      setStatus,
      (error) => {
        console.warn('[WS] connection error', error);
      },
    )
      .then(({ client, subscribe }) => {
        if (disposed) {
          void client.deactivate();
          return;
        }

        let subscriptions: ReturnType<typeof subscribe>[] = [];
        deactivate = () => {
          subscriptions.forEach((subscription) => subscription.unsubscribe());
          clearGapRecoveryTimer(chatSyncRef.current);
          void client.deactivate();
        };

        client.onConnect = () => {
          if (disposed) {
            void client.deactivate();
            return;
          }

          setStatus('connected');
          console.log('[WS] connected', normalizedSessionId);

          subscriptions.forEach((subscription) => subscription.unsubscribe());
          const questionsTopic = `/topic/sessions/${normalizedSessionId}/questions`;
          const feedbackTopic = `/topic/sessions/${normalizedSessionId}/feedback`;
          const alertsTopic = `/topic/sessions/${normalizedSessionId}/alerts`;
          const chatTopic = `/topic/sessions/${normalizedSessionId}/chat`;

          subscriptions = [subscribe(questionsTopic), subscribe(feedbackTopic), subscribe(alertsTopic), subscribe(chatTopic)];
          console.log('[WS] subscribed questions', questionsTopic);
          console.log('[WS] subscribed feedback', feedbackTopic);
          console.log('[WS] subscribed alerts', alertsTopic);
          console.log('[WS] subscribed chat', chatTopic);

          resyncRestSnapshots(queryClient, normalizedSessionId, chatSyncRef.current);
        };

        client.activate();
      })
      .catch((error) => {
        setStatus('error');
        console.warn('[WS] connection error', error);
      });

    return () => {
      disposed = true;
      console.log('[WS] disconnect', normalizedSessionId);
      deactivate?.();
      clearGapRecoveryTimer(chatSyncRef.current);
    };
  }, [queryClient, sessionId]);

  return { status };
}

function createChatSyncState(): ChatSyncState {
  return {
    lastAppliedRoomSeq: 0,
    seenMessageIds: new Set(),
    seenRoomSeqs: new Set(),
    pendingBuffer: new Map(),
    gapRecoveryTimer: null,
    recovering: false,
  };
}

function parseMessagePayload(body: string) {
  if (!body) {
    return null;
  }
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return body;
  }
}

function handleQuestionEvent(queryClient: QueryClient, sessionId: string, payload: unknown) {
  console.log('[WS] QUESTION message received', payload);
  const question = toQuestion(payload);
  if (!question) {
    queryClient.invalidateQueries({ queryKey: ['questions', sessionId] });
    return;
  }

  queryClient.setQueryData<Question[]>(['questions', sessionId], (old) => {
    if (!old) {
      return [question];
    }

    const index = old.findIndex((item) => item.questionId === question.questionId);
    if (index < 0) {
      return [question, ...old];
    }

    const next = [...old];
    next[index] = { ...next[index], ...question };
    return next;
  });
}

function handleFeedbackEvent(queryClient: QueryClient, sessionId: string, payload: unknown, seenFeedbackIds: Set<string>) {
  console.log('[WS] FEEDBACK message received', payload);
  const event = toFeedbackEvent(payload);
  if (!event?.feedbackType || !event.feedbackId) {
    queryClient.invalidateQueries({ queryKey: ['feedback-summary', sessionId] });
    queryClient.invalidateQueries({ queryKey: ['dashboard', sessionId] });
    return;
  }
  const feedbackType = event.feedbackType;

  if (seenFeedbackIds.has(event.feedbackId)) {
    return;
  }
  seenFeedbackIds.add(event.feedbackId);

  queryClient.setQueryData<FeedbackSummary>(['feedback-summary', sessionId], (old) => {
    if (!old) {
      queryClient.invalidateQueries({ queryKey: ['feedback-summary', sessionId] });
      return old;
    }

    return incrementFeedbackSummary(old, feedbackType);
  });
  queryClient.invalidateQueries({ queryKey: ['dashboard', sessionId] });
}

function handleRealtimeChatMessage(
  queryClient: QueryClient,
  sessionId: string,
  state: ChatSyncState,
  incoming: ChatMessage,
) {
  hydrateChatStateFromCache(queryClient, sessionId, state);

  if (
    state.seenMessageIds.has(incoming.messageId) ||
    state.seenRoomSeqs.has(incoming.roomSeq) ||
    incoming.roomSeq <= state.lastAppliedRoomSeq
  ) {
    return;
  }

  if (state.pendingBuffer.has(incoming.roomSeq)) {
    return;
  }

  if (incoming.roomSeq === state.lastAppliedRoomSeq + 1) {
    applyChatMessages(queryClient, sessionId, state, [incoming]);
    flushContinuousPending(queryClient, sessionId, state);
    return;
  }

  state.pendingBuffer.set(incoming.roomSeq, incoming);
  scheduleGapRecovery(queryClient, sessionId, state);
}

function hydrateChatStateFromCache(queryClient: QueryClient, sessionId: string, state: ChatSyncState) {
  const cached = queryClient.getQueryData<ChatMessage[]>(chatQueryKey(sessionId)) ?? [];
  for (const message of cached) {
    state.seenMessageIds.add(message.messageId);
    state.seenRoomSeqs.add(message.roomSeq);
    state.lastAppliedRoomSeq = Math.max(state.lastAppliedRoomSeq, message.roomSeq);
  }
}

function applyChatMessages(queryClient: QueryClient, sessionId: string, state: ChatSyncState, messages: ChatMessage[]) {
  const accepted: ChatMessage[] = [];
  for (const message of sortChatMessages(messages)) {
    if (
      state.seenMessageIds.has(message.messageId) ||
      state.seenRoomSeqs.has(message.roomSeq) ||
      message.roomSeq <= state.lastAppliedRoomSeq
    ) {
      state.pendingBuffer.delete(message.roomSeq);
      continue;
    }

    state.seenMessageIds.add(message.messageId);
    state.seenRoomSeqs.add(message.roomSeq);
    state.lastAppliedRoomSeq = Math.max(state.lastAppliedRoomSeq, message.roomSeq);
    state.pendingBuffer.delete(message.roomSeq);
    accepted.push(message);
  }

  if (accepted.length === 0) {
    return;
  }

  queryClient.setQueryData<ChatMessage[]>(chatQueryKey(sessionId), (old = []) => {
    const messageIds = new Set(old.map((message) => message.messageId));
    const roomSeqs = new Set(old.map((message) => message.roomSeq));
    const next = [...old];
    for (const message of accepted) {
      if (!messageIds.has(message.messageId) && !roomSeqs.has(message.roomSeq)) {
        next.push(message);
        messageIds.add(message.messageId);
        roomSeqs.add(message.roomSeq);
      }
    }
    return sortChatMessages(next);
  });
}

function flushContinuousPending(queryClient: QueryClient, sessionId: string, state: ChatSyncState) {
  while (state.pendingBuffer.has(state.lastAppliedRoomSeq + 1)) {
    const next = state.pendingBuffer.get(state.lastAppliedRoomSeq + 1);
    if (!next) {
      return;
    }
    applyChatMessages(queryClient, sessionId, state, [next]);
  }
}

function scheduleGapRecovery(queryClient: QueryClient, sessionId: string, state: ChatSyncState) {
  if (state.gapRecoveryTimer || state.recovering) {
    return;
  }

  state.gapRecoveryTimer = setTimeout(() => {
    state.gapRecoveryTimer = null;
    void recoverGap(queryClient, sessionId, state);
  }, GAP_RECOVERY_DELAY_MS);
}

async function recoverGap(queryClient: QueryClient, sessionId: string, state: ChatSyncState) {
  hydrateChatStateFromCache(queryClient, sessionId, state);
  if (state.recovering || state.pendingBuffer.size === 0) {
    return;
  }

  const pendingSeqs = [...state.pendingBuffer.keys()].filter((roomSeq) => roomSeq > state.lastAppliedRoomSeq).sort((a, b) => a - b);
  if (pendingSeqs.length === 0) {
    state.pendingBuffer.clear();
    return;
  }

  const afterSeq = state.lastAppliedRoomSeq;
  const beforeSeq = pendingSeqs[0];
  let recoveryFailed = false;
  state.recovering = true;

  try {
    if (beforeSeq - afterSeq > MAX_CATCH_UP_RANGE) {
      await replaceChatSnapshot(queryClient, sessionId, state);
      return;
    }

    const catchUpMessages = await chatApi.catchUp(sessionId, afterSeq, beforeSeq);
    const candidates = sortChatMessages([...catchUpMessages, ...state.pendingBuffer.values()]);
    applyChatMessages(queryClient, sessionId, state, candidates);
  } catch (error) {
    recoveryFailed = true;
    console.warn('[WS] chat catch-up failed', { sessionId, afterSeq, beforeSeq, error });
    try {
      await replaceChatSnapshot(queryClient, sessionId, state);
    } catch (fallbackError) {
      console.warn('[WS] chat snapshot fallback failed', { sessionId, fallbackError });
    }
  } finally {
    state.recovering = false;
    if (!recoveryFailed && state.pendingBuffer.size > 0) {
      scheduleGapRecovery(queryClient, sessionId, state);
    }
  }
}

async function replaceChatSnapshot(queryClient: QueryClient, sessionId: string, state: ChatSyncState) {
  clearGapRecoveryTimer(state);
  const snapshot = await chatApi.list(sessionId, CHAT_SNAPSHOT_LIMIT);
  queryClient.setQueryData<ChatMessage[]>(chatQueryKey(sessionId), snapshot);

  state.lastAppliedRoomSeq = 0;
  state.seenMessageIds.clear();
  state.seenRoomSeqs.clear();
  state.pendingBuffer.clear();
  hydrateChatStateFromCache(queryClient, sessionId, state);
}

function resyncRestSnapshots(queryClient: QueryClient, sessionId: string, state: ChatSyncState) {
  queryClient.invalidateQueries({ queryKey: ['questions', sessionId] });
  queryClient.invalidateQueries({ queryKey: ['feedback-summary', sessionId] });
  queryClient.invalidateQueries({ queryKey: ['dashboard', sessionId] });
  queryClient.invalidateQueries({ queryKey: ['sharedNote', sessionId] });
  void replaceChatSnapshot(queryClient, sessionId, state).catch((error) => {
    console.warn('[WS] chat snapshot resync failed', { sessionId, error });
  });
}

function clearGapRecoveryTimer(state: ChatSyncState) {
  if (state.gapRecoveryTimer) {
    clearTimeout(state.gapRecoveryTimer);
    state.gapRecoveryTimer = null;
  }
}

function chatQueryKey(sessionId: string) {
  return ['chatMessages', sessionId] as const;
}

function toChatMessage(payload: unknown): ChatMessage | null {
  const value = unwrapRecord(payload, ['message', 'chatMessage', 'data', 'payload']);
  if (!value) {
    return null;
  }

  const messageId = toNumber(value.messageId ?? value.chatMessageId);
  const sessionId = toNumber(value.sessionId);
  const lectureId = toNumber(value.lectureId);
  const roomSeq = toNumber(value.roomSeq);

  if (
    messageId === null ||
    sessionId === null ||
    lectureId === null ||
    roomSeq === null ||
    typeof value.senderName !== 'string' ||
    typeof value.content !== 'string' ||
    typeof value.createdAt !== 'string'
  ) {
    return null;
  }

  return {
    messageId,
    chatMessageId: messageId,
    sessionId,
    lectureId,
    roomSeq,
    senderName: value.senderName,
    content: value.content,
    createdAt: value.createdAt,
  };
}

function toQuestion(payload: unknown): Question | null {
  const value = unwrapRecord(payload, ['question', 'data', 'payload']);
  if (!value) {
    return null;
  }

  const questionId = toNumber(value.questionId);
  const sessionId = toNumber(value.sessionId);
  const lectureId = toNumber(value.lectureId);
  if (
    questionId === null ||
    sessionId === null ||
    lectureId === null ||
    typeof value.anonymousKey !== 'string' ||
    typeof value.content !== 'string' ||
    typeof value.status !== 'string' ||
    typeof value.pinned !== 'boolean' ||
    typeof value.hidden !== 'boolean' ||
    typeof value.createdAt !== 'string'
  ) {
    return null;
  }

  return {
    questionId,
    sessionId,
    lectureId,
    anonymousKey: value.anonymousKey,
    content: value.content,
    answer: typeof value.answer === 'string' || value.answer === null ? value.answer : undefined,
    status: value.status,
    pinned: value.pinned,
    hidden: value.hidden,
    createdAt: value.createdAt,
    answeredAt: typeof value.answeredAt === 'string' || value.answeredAt === null ? value.answeredAt : undefined,
  };
}

function toFeedbackEvent(payload: unknown): { feedbackId?: string; feedbackType?: FeedbackType } | null {
  const value = unwrapRecord(payload, ['feedback', 'data', 'payload']);
  if (!value) {
    return null;
  }

  const feedbackType = typeof value.feedbackType === 'string' && isFeedbackType(value.feedbackType) ? value.feedbackType : undefined;
  const rawFeedbackId = value.feedbackId;
  const feedbackId = typeof rawFeedbackId === 'string' || typeof rawFeedbackId === 'number' ? String(rawFeedbackId) : undefined;
  return { feedbackId, feedbackType };
}

function incrementFeedbackSummary(summary: FeedbackSummary, feedbackType: FeedbackType): FeedbackSummary {
  return {
    ...summary,
    totalCount: summary.totalCount + 1,
    confusedCount: feedbackType === 'CONFUSED' ? summary.confusedCount + 1 : summary.confusedCount,
    fastPaceCount: feedbackType === 'FAST_PACE' ? summary.fastPaceCount + 1 : summary.fastPaceCount,
    needExampleCount: feedbackType === 'NEED_EXAMPLE' ? summary.needExampleCount + 1 : summary.needExampleCount,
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

function isFeedbackType(value: string): value is FeedbackType {
  return value === 'CONFUSED' || value === 'FAST_PACE' || value === 'NEED_EXAMPLE';
}
