import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { lectureApi } from './api';
import type { LectureSummary } from './types';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { errorMessage } from '../../shared/utils/errorMessage';

export function LectureSearchPage() {
  const [keyword, setKeyword] = useState('');
  const [semester, setSemester] = useState('');
  const [results, setResults] = useState<LectureSummary[]>([]);
  const [joinCodes, setJoinCodes] = useState<Record<number, string>>({});
  const [message, setMessage] = useState('');
  const search = useMutation({ mutationFn: lectureApi.search, onSuccess: setResults });
  async function submit(event: FormEvent) { event.preventDefault(); search.mutate({ keyword, semester }); }
  async function join(lectureId: number) { try { await lectureApi.join(lectureId, joinCodes[lectureId] || ''); setMessage('강의에 참여했습니다.'); } catch (err) { setMessage(errorMessage(err)); } }
  return <div className="space-y-4"><Card><h1 className="text-2xl font-black">강의 검색</h1><form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-[1fr_180px_auto]"><Input placeholder="키워드" value={keyword} onChange={(e) => setKeyword(e.target.value)} /><Input placeholder="학기" value={semester} onChange={(e) => setSemester(e.target.value)} /><Button>검색</Button></form></Card>{message && <p className="rounded-md bg-blue-50 p-3 text-sm text-blue-700">{message}</p>}{search.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{search.error.message}</p>}<div className="grid gap-3 md:grid-cols-2">{results.map((lecture) => <Card key={lecture.lectureId}><Link to={`/app/lectures/${lecture.lectureId}`} className="text-lg font-bold text-blue-700">{lecture.title}</Link><p className="text-sm text-slate-500">{lecture.professorName} · {lecture.semester}</p><p className="mt-2 text-sm">{lecture.description}</p>{!lecture.enrolled && <div className="mt-3 flex gap-2"><Input placeholder="참여 코드" value={joinCodes[lecture.lectureId] || ''} onChange={(e) => setJoinCodes({ ...joinCodes, [lecture.lectureId]: e.target.value })} /><Button onClick={() => join(lecture.lectureId)} type="button">참여</Button></div>}</Card>)}</div></div>;
}

