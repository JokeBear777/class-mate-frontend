export interface SendChatMessageRequest {
  content: string;
}

export interface ChatMessage {
  messageId: number;
  chatMessageId?: number;
  sessionId: number;
  lectureId: number;
  roomSeq: number;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface RealtimeChatMessage extends ChatMessage {
  eventType?: string;
}
