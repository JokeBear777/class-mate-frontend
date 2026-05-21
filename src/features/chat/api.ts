import { api, unwrap } from '../../shared/api/axiosInstance';
import type { ChatMessage, SendChatMessageRequest } from './types';

export const chatApi = {
  async list(sessionId: string | number, limit = 50) {
    const messages = await unwrap<ChatMessage[]>(api.get(`/api/v1/sessions/${sessionId}/chat/messages`, { params: { limit } }));
    return sortChatMessages(messages.map(normalizeChatMessage));
  },
  async catchUp(sessionId: string | number, afterSeq: number, beforeSeq: number) {
    const messages = await unwrap<ChatMessage[]>(
      api.get(`/api/v1/sessions/${sessionId}/chat/messages/catch-up`, { params: { afterSeq, beforeSeq } }),
    );
    return sortChatMessages(messages.map(normalizeChatMessage));
  },
  async send(sessionId: string | number, request: SendChatMessageRequest) {
    const message = await unwrap<ChatMessage>(api.post(`/api/v1/sessions/${sessionId}/chat/messages`, request));
    return normalizeChatMessage(message);
  },
};

export function sortChatMessages(messages: ChatMessage[]) {
  return [...messages].sort((a, b) => {
    if (a.roomSeq !== b.roomSeq) {
      return a.roomSeq - b.roomSeq;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

function normalizeChatMessage(message: ChatMessage): ChatMessage {
  const raw = message as ChatMessage & { messageId?: number | string; chatMessageId?: number | string };
  const messageId = Number(raw.messageId ?? raw.chatMessageId);
  return {
    ...message,
    messageId,
    chatMessageId: messageId,
    sessionId: Number(message.sessionId),
    lectureId: Number(message.lectureId),
    roomSeq: Number(message.roomSeq),
  };
}
