import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { teamRecruitApi } from './api';
import type { TeamRecruitStatus } from './types';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { EmptyState } from '../../shared/components/EmptyState';
import { Select } from '../../shared/components/Select';

export function TeamRecruitListPage() {
  const { lectureId = '' } = useParams();
  const [status, setStatus] = useState<TeamRecruitStatus | ''>('');
  const { data, error } = useQuery({ queryKey: ['team-recruits', lectureId, status], queryFn: () => teamRecruitApi.list(lectureId, status) });
  return <div className="space-y-4"><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><h1 className="text-2xl font-black">팀 모집</h1><div className="flex gap-2"><Select value={status} onChange={(e) => setStatus(e.target.value as TeamRecruitStatus | '')}><option value="">전체</option><option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option></Select><Link to={`/lectures/${lectureId}/team-recruits/new`}><Button>모집글 작성</Button></Link></div></div>{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}{data?.length === 0 && <EmptyState title="모집글이 없습니다." />}<div className="grid gap-3 md:grid-cols-2">{data?.map((item) => <Link key={item.teamRecruitId} to={`/team-recruits/${item.teamRecruitId}`}><Card><div className="flex items-start justify-between gap-3"><h2 className="font-bold">{item.title}</h2><Badge tone={item.status === 'OPEN' ? 'green' : 'slate'}>{item.status}</Badge></div><p className="mt-2 text-sm text-slate-500">{item.authorName}</p><p className="mt-3 font-semibold">{item.currentMembers} / {item.requiredMembers}명</p></Card></Link>)}</div></div>;
}
