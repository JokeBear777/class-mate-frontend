import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { boardApi } from './api';
import type { PostType } from './types';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { Select } from '../../shared/components/Select';
import { Textarea } from '../../shared/components/Textarea';
import { errorMessage } from '../../shared/utils/errorMessage';

export function PostFormPage() {
  const { lectureId = '', postId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ postType: 'GENERAL' as PostType, title: '', content: '' });
  const [error, setError] = useState('');
  useEffect(() => { if (postId) boardApi.detail(postId).then((post) => setForm({ postType: post.postType, title: post.title, content: post.content })).catch((err) => setError(errorMessage(err))); }, [postId]);
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); try { const saved = postId ? await boardApi.update(postId, form) : await boardApi.create(lectureId, form); navigate(`/posts/${saved.postId}`); } catch (err) { setError(errorMessage(err)); } }
  return <Card className="mx-auto max-w-2xl"><h1 className="text-2xl font-black">{postId ? '게시글 수정' : '게시글 작성'}</h1><form onSubmit={submit} className="mt-5 space-y-4"><Select value={form.postType} onChange={(e) => setForm({ ...form, postType: e.target.value as PostType })}><option value="GENERAL">GENERAL</option><option value="QUESTION">QUESTION</option><option value="NOTICE">NOTICE</option><option value="MATERIAL">MATERIAL</option></Select><Input placeholder="제목" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /><Textarea placeholder="내용" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}<Button>{postId ? '수정' : '작성'}</Button></form></Card>;
}

