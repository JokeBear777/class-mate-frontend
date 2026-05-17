import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { questionApi } from './api';
import { Button } from '../../shared/components/Button';
import { Textarea } from '../../shared/components/Textarea';

export function QuestionForm({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [message, setMessage] = useState('');
  const mutation = useMutation({ mutationFn: () => questionApi.create(sessionId, content), onSuccess: () => { setContent(''); setMessage('질문이 등록되었습니다.'); queryClient.invalidateQueries({ queryKey: ['questions', sessionId] }); }, onError: (error) => setMessage(error.message) });
  function submit(event: FormEvent) { event.preventDefault(); if (content.trim()) mutation.mutate(); }
  return <form onSubmit={submit} className="space-y-3"><Textarea placeholder="익명 질문을 입력하세요" value={content} onChange={(e) => setContent(e.target.value)} maxLength={1000} /><Button disabled={mutation.isPending}>질문 등록</Button>{message && <p className="text-sm text-slate-600">{message}</p>}</form>;
}

