import { api, unwrap } from '../../shared/api/axiosInstance';
import type { NotificationItem } from './types';
export const notificationApi = {
  session: (sessionId: string | number) => unwrap<NotificationItem[]>(api.get(`/api/v1/sessions/${sessionId}/notifications`)),
  me: () => unwrap<NotificationItem[]>(api.get('/api/v1/notifications/me')),
  read: (notificationId: string | number) => unwrap<NotificationItem>(api.patch(`/api/v1/notifications/${notificationId}/read`)),
  readAll: (sessionId: string | number) => unwrap<void>(api.patch(`/api/v1/sessions/${sessionId}/notifications/read-all`)),
};
