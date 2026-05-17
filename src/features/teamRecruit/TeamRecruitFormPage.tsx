import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { teamRecruitApi } from './api';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { Textarea } from '../../shared/components/Textarea';
import { errorMessage } from '../../shared/utils/errorMessage';

export function TeamRecruitFormPage() {
  const { lectureId = '', teamRecruitId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', content: '', requiredMembers: 4, currentMembers: 1 });
  const [error, setError] = useState('');
  useEffect(() => { if (teamRecruitId) teamRecruitApi.detail(teamRecruitId).then((item) => setForm({ title: item.title, content: item.content, requiredMembers: item.requiredMembers, currentMembers: item.currentMembers })).catch((err) => setError(errorMessage(err))); }, [teamRecruitId]);
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); try { const saved = teamRecruitId ? await teamRecruitApi.update(teamRecruitId, form) : await teamRecruitApi.create(lectureId, form); navigate(`/team-recruits/${saved.teamRecruitId}`); } catch (err) { setError(errorMessage(err)); } }
  return <Card className="mx-auto max-w-2xl"><h1 className="text-2xl font-black">{teamRecruitId ? '팀 모집 수정' : '팀 모집 작성'}</h1><form onSubmit={submit} className="mt-5 space-y-4"><Input placeholder="제목" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /><Textarea placeholder="내용" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required /><div className="grid gap-3 sm:grid-cols-2"><Input type="number" min={1} max={20} value={form.requiredMembers} onChange={(e) => setForm({ ...form, requiredMembers: Number(e.target.value) })} /><Input type="number" min={1} max={20} value={form.currentMembers} onChange={(e) => setForm({ ...form, currentMembers: Number(e.target.value) })} /></div>{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}<Button>{teamRecruitId ? '수정' : '작성'}</Button></form></Card>;
}

