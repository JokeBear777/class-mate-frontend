import { Client } from '@stomp/stompjs';
import type { IMessage, StompSubscription } from '@stomp/stompjs';
import { tokenStorage } from '../../shared/auth/tokenStorage';

export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';

export interface ClassMateStompClient {
  client: Client;
  subscribe: (topic: string) => StompSubscription;
}

export async function createStompClient(
  onMessage: (topic: string, message: IMessage) => void,
  onStatus: (status: RealtimeStatus) => void,
  onConnectionError: (error: unknown) => void,
): Promise<ClassMateStompClient> {
  const token = tokenStorage.getToken();
  if (!token) {
    throw new Error('Access token is required for WebSocket connection.');
  }

  const brokerURL = toWebSocketUrl(import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080/ws');
  console.log('[WS] connect headers prepared', { hasAuthorization: true });
  console.log('[WS] brokerURL', brokerURL);

  const client = new Client({
    brokerURL,
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 5000,
    debug: (message) => console.log('[STOMP]', message),
    onConnect: () => onStatus('connected'),
    onDisconnect: () => onStatus('disconnected'),
    onStompError: (frame) => {
      onStatus('error');
      onConnectionError(frame);
    },
    onWebSocketError: (event) => {
      onStatus('error');
      onConnectionError(event);
    },
  });

  return {
    client,
    subscribe: (topic: string) => client.subscribe(topic, (message) => onMessage(topic, message)),
  };
}

export function toWebSocketUrl(url: string) {
  if (url.startsWith('http://')) {
    return url.replace('http://', 'ws://');
  }
  if (url.startsWith('https://')) {
    return url.replace('https://', 'wss://');
  }
  return url;
}
