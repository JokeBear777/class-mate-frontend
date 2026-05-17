export type SessionStatus = 'ACTIVE' | 'ENDED';
export interface LectureSession { sessionId: number; lectureId: number; title?: string; status: SessionStatus; startedAt?: string; endedAt?: string | null; }
