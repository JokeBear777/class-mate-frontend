import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from './api';
import { useAuthStore } from '../../shared/auth/useAuthStore';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { errorMessage } from '../../shared/utils/errorMessage';

export function LoginPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError('');
    try { const auth = await authApi.login({ email, password }); setAuth(auth); navigate('/app/lectures'); }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-4"><Card className="w-full max-w-md"><h1 className="text-2xl font-black text-slate-900">class-mate 로그인</h1><p className="mt-1 text-sm text-slate-500">수업 질문과 피드백을 실시간으로 확인하세요.</p><form onSubmit={submit} className="mt-6 space-y-4"><Input type="email" placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} required /><Input type="password" placeholder="password" value={password} onChange={(e) => setPassword(e.target.value)} required />{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}<Button className="w-full" disabled={loading}>{loading ? '로그인 중...' : '로그인'}</Button></form><p className="mt-4 text-center text-sm text-slate-600">계정이 없나요? <Link className="font-semibold text-blue-700" to="/signup">회원가입</Link></p></Card></main>;
}

