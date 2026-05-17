import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { lectureApi } from './api';
import { SessionListSection } from '../session/SessionListSection';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { Loading } from '../../shared/components/Loading';
import { errorMessage } from '../../shared/utils/errorMessage';

export function LectureDetailPage() {
  const { lectureId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const detail = useQuery({ queryKey: ['lecture', lectureId], queryFn: () => lectureApi.detail(lectureId) });
  const sessions = useQuery({ queryKey: ['lecture', lectureId, 'sessions'], queryFn: () => lectureApi.sessions(lectureId) });
  const isStaff = detail.data?.role === 'PROFESSOR' || detail.data?.role === 'ASSISTANT';
  async function start(event: FormEvent) { event.preventDefault(); try { const session = await lectureApi.startSession(lectureId, title); await queryClient.invalidateQueries({ queryKey: ['lecture', lectureId, 'sessions'] }); navigate(`/professor/lectures/${lectureId}/sessions/${session.sessionId}/dashboard`); } catch (err) { setMessage(errorMessage(err)); } }
  if (detail.isLoading) return <Loading />;
  return <div className="space-y-4"><Card><div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"><div><h1 className="text-2xl font-black">{detail.data?.title}</h1><p className="text-sm text-slate-500">{detail.data?.professorName} · {detail.data?.semester}</p><p className="mt-3 text-slate-700">{detail.data?.description}</p></div><Badge tone={isStaff ? 'blue' : 'green'}>{detail.data?.role}</Badge></div><div className="mt-4 flex flex-wrap gap-2"><Link to={`/lectures/${lectureId}/posts`}><Button variant="secondary">게시판</Button></Link><Link to={`/lectures/${lectureId}/team-recruits`}><Button variant="secondary">팀 모집</Button></Link></div></Card>{isStaff && <Card><h2 className="font-bold">수업 세션 시작</h2><form onSubmit={start} className="mt-3 flex flex-col gap-2 md:flex-row"><Input placeholder="세션 제목" value={title} onChange={(e) => setTitle(e.target.value)} /><Button>시작</Button></form>{message && <p className="mt-2 text-sm text-red-600">{message}</p>}</Card>}<section className="space-y-3"><h2 className="text-xl font-bold">수업 세션</h2>{sessions.isLoading ? <Loading /> : <SessionListSection lectureId={lectureId} sessions={sessions.data || []} role={detail.data?.role} />}</section></div>;
}

