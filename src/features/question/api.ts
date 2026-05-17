import { api, unwrap } from '../../shared/api/axiosInstance';
import type { Question } from './types';

export const questionApi = {
  create: (sessionId: string | number, content: string) => unwrap<Question>(api.post(`/api/v1/sessions/${sessionId}/questions`, { content })),
  list: (sessionId: string | number) => unwrap<Question[]>(api.get(`/api/v1/sessions/${sessionId}/questions`)),
  detail: (questionId: string | number) => unwrap<Question>(api.get(`/api/v1/questions/${questionId}`)),
  answer: (questionId: string | number, answer: string) => unwrap<Question>(api.patch(`/api/v1/questions/${questionId}/answer`, { answer })),
  pin: (questionId: string | number, pinned: boolean) => unwrap<Question>(api.patch(`/api/v1/questions/${questionId}/pin`, null, { params: { pinned } })),
  hide: (questionId: string | number, hidden: boolean) => unwrap<Question>(api.patch(`/api/v1/questions/${questionId}/hide`, null, { params: { hidden } })),
};
