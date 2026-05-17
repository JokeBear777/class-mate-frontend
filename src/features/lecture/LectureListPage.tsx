import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { lectureApi } from './api';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { EmptyState } from '../../shared/components/EmptyState';
import { Loading } from '../../shared/components/Loading';

export function LectureListPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['lectures', 'me'], queryFn: lectureApi.myLectures });
  return <div className="space-y-5"><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><h1 className="text-2xl font-black">내 강의</h1><p className="text-sm text-slate-500">참여 중인 강의와 실시간 세션으로 이동합니다.</p></div><div className="flex flex-wrap gap-2"><Link to="/app/lectures/create"><Button>강의 생성</Button></Link><Link to="/app/lectures/search"><Button variant="secondary">강의 검색</Button></Link><Link to="/app/lectures/join"><Button variant="secondary">코드 참여</Button></Link></div></div>{isLoading && <Loading />}{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{String(error.message)}</p>}{data?.length === 0 && <EmptyState title="아직 참여 중인 강의가 없습니다." description="강의를 만들거나 참여 코드로 들어가세요." />}<div className="grid gap-3 md:grid-cols-2">{data?.map((lecture) => <Link key={lecture.lectureId} to={`/app/lectures/${lecture.lectureId}`}><Card className="h-full"><div className="flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{lecture.title}</h2><Badge tone="blue">{lecture.semester}</Badge></div><p className="mt-2 text-sm text-slate-500">{lecture.professorName}</p><p className="mt-3 line-clamp-2 text-sm text-slate-600">{lecture.description || '설명이 없습니다.'}</p></Card></Link>)}</div></div>;
}
