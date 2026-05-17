import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { lectureApi } from './api';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { Textarea } from '../../shared/components/Textarea';
import { errorMessage } from '../../shared/utils/errorMessage';

export function LectureCreatePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', semester: '2026-1', description: '' });
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); try { const lecture = await lectureApi.create(form); setJoinCode(lecture.joinCode || ''); setTimeout(() => navigate(`/app/lectures/${lecture.lectureId}`), 700); } catch (err) { setError(errorMessage(err)); } }
  return <Card className="mx-auto max-w-2xl"><h1 className="text-2xl font-black">강의 생성</h1><form onSubmit={submit} className="mt-5 space-y-4"><Input placeholder="강의명" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /><Input placeholder="학기" value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} required /><Textarea placeholder="강의 설명" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />{joinCode && <p className="rounded-md bg-blue-50 p-3 font-semibold text-blue-700">학생 참여 코드: {joinCode}</p>}{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}<Button>생성</Button></form></Card>;
}

