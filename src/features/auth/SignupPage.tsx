import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from './api';
import type { UserRole } from './types';
import { useAuthStore } from '../../shared/auth/useAuthStore';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { Select } from '../../shared/components/Select';
import { errorMessage } from '../../shared/utils/errorMessage';

export function SignupPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [form, setForm] = useState({ email: '', password: '', name: '', role: 'STUDENT' as UserRole });
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    try { const auth = await authApi.signup(form); setAuth(auth); navigate('/app/lectures'); } catch (err) { setError(errorMessage(err)); }
  }
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-4"><Card className="w-full max-w-md"><h1 className="text-2xl font-black">회원가입</h1><form onSubmit={submit} className="mt-6 space-y-4"><Input type="email" placeholder="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /><Input placeholder="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /><Input type="password" placeholder="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} /><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}><option value="STUDENT">STUDENT</option><option value="PROFESSOR">PROFESSOR</option></Select>{error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}<Button className="w-full">가입하기</Button></form><p className="mt-4 text-center text-sm"><Link className="text-blue-700" to="/login">로그인으로 돌아가기</Link></p></Card></main>;
}

