import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { boardApi } from './api';
import type { PostType } from './types';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { EmptyState } from '../../shared/components/EmptyState';
import { Select } from '../../shared/components/Select';
import { formatDate } from '../../shared/utils/formatDate';

export function PostListPage() {
  const { lectureId = '' } = useParams();
  const [type, setType] = useState<PostType | ''>('');
  const { data, error } = useQuery({ queryKey: ['posts', lectureId, type], queryFn: () => boardApi.list(lectureId, type) });
  return <div className="space-y-4"><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><h1 className="text-2xl font-black">게시판</h1><div className="flex gap-2"><Select value={type} onChange={(e) => setType(e.target.value as PostType | '')}><option value="">전체</option><option value="GENERAL">GENERAL</option><option value="QUESTION">QUESTION</option><option value="NOTICE">NOTICE</option><option value="MATERIAL">MATERIAL</option></Select><Link to={`/lectures/${lectureId}/posts/new`}><Button>작성</Button></Link></div></div>{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}{data?.length === 0 && <EmptyState title="게시글이 없습니다." />}<div className="grid gap-3">{data?.map((post) => <Link key={post.postId} to={`/posts/${post.postId}`}><Card><div className="flex flex-wrap items-center gap-2"><Badge tone="blue">{post.postType}</Badge><h2 className="font-bold">{post.title}</h2></div><p className="mt-2 text-sm text-slate-500">{post.authorName} · {formatDate(post.createdAt)}</p></Card></Link>)}</div></div>;
}
