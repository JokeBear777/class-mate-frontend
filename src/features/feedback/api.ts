import { api, unwrap } from '../../shared/api/axiosInstance';
import type { FeedbackSummary, FeedbackType } from './types';

export const feedbackApi = {
  create: (sessionId: string | number, feedbackType: FeedbackType) => unwrap<unknown>(api.post(`/api/v1/sessions/${sessionId}/feedback`, { feedbackType })),
  summary: (sessionId: string | number) => unwrap<FeedbackSummary>(api.get(`/api/v1/sessions/${sessionId}/feedback/summary`)),
};
