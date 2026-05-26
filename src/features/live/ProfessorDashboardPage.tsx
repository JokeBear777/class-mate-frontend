import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { SessionChatPanel } from '../chat/SessionChatPanel';
import { lectureApi } from '../lecture/api';
import { MonitoringPanel } from '../monitoring/MonitoringPanel';
import { NotificationPanel } from '../notification/NotificationPanel';
import { QuestionList } from '../question/QuestionList';
import { useSessionRealtime } from '../realtime/useSessionRealtime';
import { SessionSharedNotePanel } from '../sharedNote/SessionSharedNotePanel';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';

export function ProfessorDashboardPage() {
  const { lectureId = '', sessionId = '' } = useParams();

  useEffect(() => {
    console.log('[WS] ProfessorDashboardPage mounted', { lectureId, sessionId, sessionIdType: typeof sessionId });
  }, [lectureId, sessionId]);

  const { status } = useSessionRealtime(sessionId);

  async function endSession() {
    await lectureApi.endSession(sessionId);
    window.location.assign(`/app/lectures/${lectureId}`);
  }

  return (
    <div className="space-y-4 lg:flex lg:h-[calc(100vh-6rem)] lg:min-h-0 lg:flex-col lg:gap-4 lg:space-y-0">
      <Card className="shrink-0">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-black">교수자 대시보드</h1>
            <p className="text-sm text-slate-500">
              강의 #{lectureId} · 세션 #{sessionId}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={status === 'connected' ? 'green' : status === 'error' ? 'red' : 'amber'}>WS {status}</Badge>
            <Button variant="danger" onClick={endSession}>
              수업 종료
            </Button>
          </div>
        </div>
        {status === 'error' && (
          <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
            WebSocket 연결에 실패했습니다. REST 조회와 채팅 API는 계속 사용할 수 있습니다.
          </p>
        )}
      </Card>

      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.8fr)_360px]">
        <section className="min-w-0 lg:min-h-0 lg:overflow-hidden">
          <h2 className="mb-3 text-xl font-bold">질문 관리</h2>
          <div className="lg:h-[calc(100%-2.5rem)] lg:min-h-0 lg:overflow-y-auto lg:pr-1">
            <QuestionList sessionId={sessionId} />
          </div>
        </section>
        <section className="min-w-0 space-y-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <MonitoringPanel sessionId={sessionId} />
          <NotificationPanel sessionId={sessionId} />
          <SessionSharedNotePanel sessionId={sessionId} />
        </section>
        <aside className="min-w-0 lg:min-h-0 lg:overflow-hidden">
          <SessionChatPanel sessionId={sessionId} />
        </aside>
      </div>
    </div>
  );
}
