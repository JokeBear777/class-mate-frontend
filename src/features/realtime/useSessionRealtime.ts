import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ChatMessage } from '../chat/types';
import { tokenStorage } from '../../shared/auth/tokenStorage';
import { createStompClient, type RealtimeStatus } from './stompClient';

export function useSessionRealtime(sessionId?: string | null) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RealtimeStatus>('idle');

  useEffect(() => {
    const normalizedSessionId = sessionId?.trim();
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
    createStompClient((topic, message) => {
      const payload = parseMessagePayload(message.body);

      if (topic.includes('/questions')) {
        console.log('[WS] QUESTION message received', payload);
        queryClient.invalidateQueries({ queryKey: ['questions', normalizedSessionId] });
        console.log('[WS] invalidated questions', ['questions', normalizedSessionId]);
      }
      if (topic.includes('/feedback')) {
        console.log('[WS] FEEDBACK message received', payload);
        queryClient.invalidateQueries({ queryKey: ['feedback-summary', normalizedSessionId] });
        queryClient.invalidateQueries({ queryKey: ['dashboard', normalizedSessionId] });
        console.log('[WS] invalidated feedback/dashboard', [
          ['feedback-summary', normalizedSessionId],
          ['dashboard', normalizedSessionId],
        ]);
      }
      if (topic.includes('/alerts')) {
        console.log('[WS] ALERT message received', payload);
        queryClient.invalidateQueries({ queryKey: ['dashboard', normalizedSessionId] });
        queryClient.invalidateQueries({ queryKey: ['notifications', normalizedSessionId] });
        console.log('[WS] invalidated alerts/notifications', [
          ['dashboard', normalizedSessionId],
          ['notifications', normalizedSessionId],
        ]);
      }
      if (topic.includes('/chat')) {
        console.log('[WS] CHAT message received', payload);
        queryClient.setQueryData<ChatMessage[]>(['chatMessages', normalizedSessionId], (old = []) => {
          const chatMessage = toChatMessage(payload);
          if (!chatMessage || old.some((item) => item.chatMessageId === chatMessage.chatMessageId)) {
            return old;
          }
          return [...old, chatMessage].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        });
        queryClient.invalidateQueries({ queryKey: ['chatMessages', normalizedSessionId] });
        console.log('[WS] updated chatMessages', ['chatMessages', normalizedSessionId]);
      }
    }, setStatus, (error) => {
      console.warn('[WS] connection error', error);
    })
      .then(({ client, subscribe }) => {
        if (disposed) {
          void client.deactivate();
          return;
        }

        let subscriptions: ReturnType<typeof subscribe>[] = [];
        deactivate = () => {
          subscriptions.forEach((subscription) => subscription.unsubscribe());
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
    };
  }, [queryClient, sessionId]);

  return { status };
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

function toChatMessage(payload: unknown): ChatMessage | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const value = payload as Partial<ChatMessage>;
  if (
    value.chatMessageId === undefined ||
    value.sessionId === undefined ||
    value.lectureId === undefined ||
    !value.senderName ||
    !value.content ||
    !value.createdAt
  ) {
    return null;
  }

  return {
    chatMessageId: Number(value.chatMessageId),
    sessionId: Number(value.sessionId),
    lectureId: Number(value.lectureId),
    senderName: String(value.senderName),
    content: String(value.content),
    createdAt: String(value.createdAt),
  };
}
