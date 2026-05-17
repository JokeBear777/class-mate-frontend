export interface SendChatMessageRequest {
  content: string;
}

export interface ChatMessage {
  chatMessageId: number;
  sessionId: number;
  lectureId: number;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface RealtimeChatMessage extends ChatMessage {
  eventType?: string;
}
