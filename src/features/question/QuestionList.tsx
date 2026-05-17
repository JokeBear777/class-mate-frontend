import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { questionApi } from './api';
import type { Question } from './types';
import { Badge } from '../../shared/components/Badge';
import { Button } from '../../shared/components/Button';
import { Card } from '../../shared/components/Card';
import { Input } from '../../shared/components/Input';
import { Loading } from '../../shared/components/Loading';

function QuestionItem({ question, sessionId }: { question: Question; sessionId: string }) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState(question.answer || '');
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['questions', sessionId] });
  const answerMutation = useMutation({ mutationFn: () => questionApi.answer(question.questionId, answer), onSuccess: refresh });
  const pinMutation = useMutation({ mutationFn: () => questionApi.pin(question.questionId, !question.pinned), onSuccess: refresh });
  const hideMutation = useMutation({ mutationFn: () => questionApi.hide(question.questionId, !question.hidden), onSuccess: refresh });
  function submit(event: FormEvent) { event.preventDefault(); answerMutation.mutate(); }
  return <Card><div className="flex flex-wrap items-center gap-2"><Badge tone={question.pinned ? 'amber' : 'slate'}>{question.pinned ? 'PINNED' : question.status}</Badge>{question.hidden && <Badge tone="red">HIDDEN</Badge>}<span className="text-sm text-slate-500">{question.anonymousKey}</span></div><p className="mt-3 font-semibold">{question.content}</p><form onSubmit={submit} className="mt-3 flex flex-col gap-2 md:flex-row"><Input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="답변 입력" /><Button>답변</Button></form><div className="mt-3 flex gap-2"><Button type="button" variant="secondary" onClick={() => pinMutation.mutate()}>{question.pinned ? '고정 해제' : '고정'}</Button><Button type="button" variant="secondary" onClick={() => hideMutation.mutate()}>{question.hidden ? '숨김 해제' : '숨김'}</Button></div></Card>;
}

export function QuestionList({ sessionId }: { sessionId: string }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['questions', sessionId], queryFn: () => questionApi.list(sessionId) });
  if (isLoading) return <Loading />;
  if (error) return <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error.message}</p>;
  return <div className="grid gap-3">{data?.map((question) => <QuestionItem key={question.questionId} question={question} sessionId={sessionId} />)}</div>;
}

