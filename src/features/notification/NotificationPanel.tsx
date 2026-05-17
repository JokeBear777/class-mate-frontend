import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationApi } from './api';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { formatDate } from '../../shared/utils/formatDate';

export function NotificationPanel({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['notifications', sessionId], queryFn: () => notificationApi.session(sessionId), retry: 0 });
  async function markRead(id: number) { await notificationApi.read(id); queryClient.invalidateQueries({ queryKey: ['notifications', sessionId] }); }
  async function readAll() { await notificationApi.readAll(sessionId); queryClient.invalidateQueries({ queryKey: ['notifications', sessionId] }); }
  if (error) return <Card><h3 className="font-bold">알림</h3><p className="mt-2 text-sm text-slate-500">Notification API가 아직 준비되지 않았거나 응답하지 않습니다.</p></Card>;
  return <Card><div className="flex items-center justify-between"><h3 className="font-bold">알림</h3><Button variant="secondary" onClick={readAll}>전체 읽음</Button></div><div className="mt-3 space-y-2">{data?.length ? data.map((item) => <div key={item.notificationId} className="rounded-md border border-slate-200 p-3"><p className="font-semibold">{item.title || item.notificationType || '알림'}</p><p className="text-sm text-slate-600">{item.message}</p><p className="text-xs text-slate-400">{formatDate(item.createdAt)}</p>{!item.read && <Button className="mt-2" variant="secondary" onClick={() => markRead(item.notificationId)}>읽음</Button>}</div>) : <p className="text-sm text-slate-500">알림이 없습니다.</p>}</div></Card>;
}
