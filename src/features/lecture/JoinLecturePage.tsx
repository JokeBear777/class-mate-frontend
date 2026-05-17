import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { lectureApi } from './api';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { errorMessage } from '../../shared/utils/errorMessage';

export function JoinLecturePage() {
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); try { await lectureApi.joinCode(joinCode); navigate('/app/lectures'); } catch (err) { setError(errorMessage(err)); } }
  return <Card className="mx-auto max-w-md"><h1 className="text-2xl font-black">참여 코드 입력</h1><form onSubmit={submit} className="mt-5 space-y-4"><Input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="A1B2C3" required />{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}<Button className="w-full">강의 참여</Button></form></Card>;
}

