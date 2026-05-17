export function Loading({ label = '불러오는 중...' }: { label?: string }) {
  return <div className="rounded-lg bg-white p-6 text-center text-sm text-slate-500">{label}</div>;
}
