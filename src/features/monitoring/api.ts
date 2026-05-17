import { api, unwrap } from '../../shared/api/axiosInstance';
import type { MonitoringAlert, SessionDashboard } from './types';
export const monitoringApi = {
  sessionDashboard: (sessionId: string | number) => unwrap<SessionDashboard>(api.get(`/api/v1/sessions/${sessionId}/dashboard`)),
  alerts: (sessionId: string | number) => unwrap<MonitoringAlert[]>(api.get(`/api/v1/sessions/${sessionId}/alerts`)),
};
