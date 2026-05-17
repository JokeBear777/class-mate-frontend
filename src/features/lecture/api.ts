import { api, unwrap } from '../../shared/api/axiosInstance';
import type { LectureDetail, LectureResponse, LectureSession, LectureSummary } from './types';

export const lectureApi = {
  myLectures: () => unwrap<LectureSummary[]>(api.get('/api/v1/lectures/me')),
  create: (request: { title: string; semester: string; description: string }) => unwrap<LectureResponse>(api.post('/api/v1/lectures', request)),
  search: (params: { keyword?: string; semester?: string }) => unwrap<LectureSummary[]>(api.get('/api/v1/lectures/search', { params })),
  detail: (lectureId: string | number) => unwrap<LectureDetail>(api.get(`/api/v1/lectures/${lectureId}`)),
  join: (lectureId: string | number, joinCode: string) => unwrap<LectureResponse>(api.post(`/api/v1/lectures/${lectureId}/join`, { joinCode })),
  joinCode: (joinCode: string) => unwrap<LectureResponse>(api.post('/api/v1/lectures/join-code', { joinCode })),
  sessions: (lectureId: string | number) => unwrap<LectureSession[]>(api.get(`/api/v1/lectures/${lectureId}/sessions`)),
  startSession: (lectureId: string | number, title: string) => unwrap<LectureSession>(api.post(`/api/v1/lectures/${lectureId}/sessions`, { title })),
  endSession: (sessionId: string | number) => unwrap<LectureSession>(api.patch(`/api/v1/sessions/${sessionId}/end`)),
};
