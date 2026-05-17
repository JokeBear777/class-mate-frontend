import { useQuery } from '@tanstack/react-query';
import { monitoringApi } from './api';
import { feedbackApi } from '../feedback/api';
import { Badge } from '../../shared/components/Badge';
import { Card } from '../../shared/components/Card';
import { Loading } from '../../shared/components/Loading';

export function MonitoringPanel({ sessionId }: { sessionId: string }) {
  const dashboard = useQuery({ queryKey: ['dashboard', sessionId], queryFn: () => monitoringApi.sessionDashboard(sessionId) });
  const feedback = useQuery({ queryKey: ['feedback-summary', sessionId], queryFn: () => feedbackApi.summary(sessionId) });
  if (dashboard.isLoading) return <Loading />;
  const metric = dashboard.data?.metric;
  return <div className="space-y-3"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Card><p className="text-sm text-slate-500">질문</p><p className="text-2xl font-black">{metric?.questionCount ?? 0}</p></Card><Card><p className="text-sm text-slate-500">대기 질문</p><p className="text-2xl font-black">{metric?.waitingQuestionCount ?? 0}</p></Card><Card><p className="text-sm text-slate-500">피드백</p><p className="text-2xl font-black">{metric?.feedbackCount ?? feedback.data?.totalCount ?? 0}</p></Card><Card><p className="text-sm text-slate-500">혼란 점수</p><p className="text-2xl font-black">{metric?.confusionScore?.toFixed(1) ?? '0.0'}</p></Card></div><Card><h3 className="font-bold">피드백 요약</h3><div className="mt-3 grid gap-2 sm:grid-cols-3"><Badge tone="red">이해 어려움 {feedback.data?.confusedCount ?? 0}</Badge><Badge tone="amber">속도 빠름 {feedback.data?.fastPaceCount ?? 0}</Badge><Badge tone="blue">예시 필요 {feedback.data?.needExampleCount ?? 0}</Badge></div></Card><Card><h3 className="font-bold">이상 상황 알림</h3><div className="mt-3 space-y-2">{dashboard.data?.alerts?.length ? dashboard.data.alerts.map((alert) => <p key={alert.alertId} className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">[{alert.severity}] {alert.message}</p>) : <p className="text-sm text-slate-500">알림이 없습니다.</p>}</div></Card></div>;
}
