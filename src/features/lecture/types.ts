export interface LectureSummary { lectureId: number; title: string; professorName: string; semester: string; description?: string; enrolled: boolean; }
export interface LectureDetail extends LectureSummary { role: string; createdAt: string; }
export interface LectureResponse { lectureId: number; title: string; professorName: string; semester: string; description?: string; joinCode?: string; createdAt: string; }
export interface LectureSession { sessionId: number; lectureId: number; title?: string; status: 'ACTIVE' | 'ENDED'; startedAt?: string; endedAt?: string | null; }
