import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { teamRecruitApi } from './api';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Loading } from '../../shared/components/Loading';

export function TeamRecruitDetailPage() {
  const { teamRecruitId = '' } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['team-recruit', teamRecruitId], queryFn: () => teamRecruitApi.detail(teamRecruitId) });
  async function close() { await teamRecruitApi.close(teamRecruitId); refetch(); }
  async function remove() { await teamRecruitApi.remove(teamRecruitId); navigate(`/lectures/${data?.lectureId}/team-recruits`); }
  if (isLoading) return <Loading />;
  if (error) return <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error.message}</p>;
  return <Card className="mx-auto max-w-3xl"><div className="flex flex-wrap items-center gap-2"><Badge tone={data?.status === 'OPEN' ? 'green' : 'slate'}>{data?.status}</Badge><span className="text-sm text-slate-500">{data?.authorName}</span></div><h1 className="mt-3 text-2xl font-black">{data?.title}</h1><p className="mt-3 text-lg font-semibold">{data?.currentMembers} / {data?.requiredMembers}명</p><p className="mt-5 whitespace-pre-wrap text-slate-700">{data?.content}</p><div className="mt-6 flex flex-wrap gap-2"><Link to={`/team-recruits/${teamRecruitId}/edit`}><Button variant="secondary">수정</Button></Link><Button variant="secondary" onClick={close}>마감</Button><Button variant="danger" onClick={remove}>삭제</Button></div></Card>;
}
