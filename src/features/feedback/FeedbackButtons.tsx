import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { feedbackApi } from './api';
import type { FeedbackType } from './types';
import { Button } from '../../shared/components/Button';

const buttons: { type: FeedbackType; label: string }[] = [
  { type: 'CONFUSED', label: '이해가 어려워요' },
  { type: 'FAST_PACE', label: '속도가 빨라요' },
  { type: 'NEED_EXAMPLE', label: '예시가 필요해요' },
];

export function FeedbackButtons({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');
  const mutation = useMutation({ mutationFn: (type: FeedbackType) => feedbackApi.create(sessionId, type), onSuccess: () => { setMessage('피드백이 제출되었습니다.'); queryClient.invalidateQueries({ queryKey: ['feedback-summary', sessionId] }); }, onError: (error) => setMessage(error.message) });
  return <div className="space-y-2"><div className="grid gap-2 sm:grid-cols-3">{buttons.map((button) => <Button key={button.type} type="button" variant="secondary" onClick={() => mutation.mutate(button.type)}>{button.label}</Button>)}</div>{message && <p className="text-sm text-slate-600">{message}</p>}</div>;
}
