import { Link, useParams } from 'react-router-dom';
import { SessionChatPanel } from '../chat/SessionChatPanel';
import { FeedbackButtons } from '../feedback/FeedbackButtons';
import { QuestionForm } from '../question/QuestionForm';
import { useSessionRealtime } from '../realtime/useSessionRealtime';
import { SessionSharedNotePanel } from '../sharedNote/SessionSharedNotePanel';
import { Badge } from '../../shared/components/Badge';
import { Card } from '../../shared/components/Card';

export function StudentLiveSessionPage() {
  const { lectureId = '', sessionId = '' } = useParams();
  const { status } = useSessionRealtime(sessionId);

  return (
    <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <main className="min-w-0 space-y-4">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-black">실시간 수업</h1>
              <p className="text-sm text-slate-500">
                강의 #{lectureId} · 세션 #{sessionId}
              </p>
            </div>
            <Badge tone={status === 'connected' ? 'green' : status === 'error' ? 'red' : 'amber'}>WS {status}</Badge>
          </div>
          {status === 'error' && (
            <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              WebSocket 연결에 실패했습니다. 질문, 피드백, 채팅 API는 계속 사용할 수 있습니다.
            </p>
          )}
        </Card>
        <Card>
          <h2 className="mb-3 font-bold">익명 질문</h2>
          <QuestionForm sessionId={sessionId} />
        </Card>
        <Card>
          <h2 className="mb-3 font-bold">빠른 피드백</h2>
          <FeedbackButtons sessionId={sessionId} />
        </Card>
        <SessionSharedNotePanel sessionId={sessionId} />
        <Link className="text-sm font-semibold text-blue-700" to={`/app/lectures/${lectureId}`}>
          강의로 돌아가기
        </Link>
      </main>
      <aside className="min-h-0 min-w-0 lg:h-[min(600px,calc(100vh-8rem))]">
        <SessionChatPanel sessionId={sessionId} />
      </aside>
    </div>
  );
}
