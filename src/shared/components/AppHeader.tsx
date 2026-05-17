import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../auth/useAuthStore';
import { Button } from './Button';

export function AppHeader() {
  const navigate = useNavigate();
  const { user, clearAuth } = useAuthStore();
  return <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between"><Link to="/app/lectures" className="text-xl font-black text-blue-700">class-mate</Link><nav className="flex flex-wrap items-center gap-2 text-sm"><Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/app/lectures">내 강의</Link><Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/app/lectures/search">검색</Link><Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/app/lectures/join">코드 참여</Link><span className="text-slate-500">{user?.name} {user?.role && `(${user.role})`}</span><Button variant="secondary" onClick={() => { clearAuth(); navigate('/login'); }}>로그아웃</Button></nav></div></header>;
}
