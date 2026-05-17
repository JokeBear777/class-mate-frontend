import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { boardApi } from './api';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Loading } from '../../shared/components/Loading';
import { formatDate } from '../../shared/utils/formatDate';

export function PostDetailPage() {
  const { postId = '' } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({ queryKey: ['post', postId], queryFn: () => boardApi.detail(postId) });
  async function remove() { await boardApi.remove(postId); navigate(`/lectures/${data?.lectureId}/posts`); }
  if (isLoading) return <Loading />;
  if (error) return <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error.message}</p>;
  return <Card className="mx-auto max-w-3xl"><div className="flex flex-wrap items-center gap-2"><Badge tone="blue">{data?.postType}</Badge><span className="text-sm text-slate-500">{data?.authorName} · {formatDate(data?.createdAt)}</span></div><h1 className="mt-3 text-2xl font-black">{data?.title}</h1><p className="mt-5 whitespace-pre-wrap text-slate-700">{data?.content}</p><div className="mt-6 flex gap-2"><Link to={`/posts/${postId}/edit`}><Button variant="secondary">수정</Button></Link><Button variant="danger" onClick={remove}>삭제</Button></div></Card>;
}
