import { Link } from 'react-router-dom';
import type { LectureSession } from '../lecture/types';
import { Badge } from '../../shared/components/Badge';
import { Card } from '../../shared/components/Card';
import { formatDate } from '../../shared/utils/formatDate';

export function SessionListSection({ lectureId, sessions, role }: { lectureId: string; sessions: LectureSession[]; role?: string }) {
  return <div className="grid gap-3">{sessions.map((session) => <Card key={session.sessionId}><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><div className="flex items-center gap-2"><h3 className="font-bold">{session.title || '수업 세션'}</h3><Badge tone={session.status === 'ACTIVE' ? 'green' : 'slate'}>{session.status}</Badge></div><p className="text-sm text-slate-500">시작 {formatDate(session.startedAt)} · 종료 {formatDate(session.endedAt)}</p></div>{session.status === 'ACTIVE' && <Link className="rounded-md bg-blue-600 px-4 py-2 text-center text-sm font-semibold text-white" to={role === 'PROFESSOR' || role === 'ASSISTANT' ? `/professor/lectures/${lectureId}/sessions/${session.sessionId}/dashboard` : `/student/lectures/${lectureId}/sessions/${session.sessionId}/live`}>입장</Link>}</div></Card>)}</div>;
}
