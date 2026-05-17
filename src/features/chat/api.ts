import { api, unwrap } from '../../shared/api/axiosInstance';
import type { ChatMessage, SendChatMessageRequest } from './types';

export const chatApi = {
  list(sessionId: string | number) {
    return unwrap<ChatMessage[]>(api.get(`/api/v1/sessions/${sessionId}/chat/messages`));
  },
  send(sessionId: string | number, request: SendChatMessageRequest) {
    return unwrap<ChatMessage>(api.post(`/api/v1/sessions/${sessionId}/chat/messages`, request));
  },
};
