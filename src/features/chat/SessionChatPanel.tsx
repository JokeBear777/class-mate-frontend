import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi } from './api';
import type { ChatMessage } from './types';
import { Button } from '../../shared/components/Button';
import { Textarea } from '../../shared/components/Textarea';
import { formatDate } from '../../shared/utils/formatDate';

const CHAT_LIMIT = 500;
const NEAR_BOTTOM_THRESHOLD = 80;

export function SessionChatPanel({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [message, setMessage] = useState('');
  const [isUserNearBottom, setIsUserNearBottom] = useState(true);
  const [hasNewMessage, setHasNewMessage] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const previousMessageCountRef = useRef(0);

  const query = useQuery({
    queryKey: ['chatMessages', sessionId],
    queryFn: () => chatApi.list(sessionId),
    enabled: Boolean(sessionId),
  });
  const sortedMessages = useMemo(() => sortMessages(query.data ?? []), [query.data]);

  const mutation = useMutation({
    mutationFn: () => chatApi.send(sessionId, { content: content.trim() }),
    onSuccess: (created) => {
      setContent('');
      setMessage('');
      setIsUserNearBottom(true);
      setHasNewMessage(false);
      queryClient.setQueryData<ChatMessage[]>(['chatMessages', sessionId], (old = []) => appendMessage(old, created));
      setTimeout(() => scrollToBottom('smooth'), 0);
    },
    onError: (error) => setMessage(error.message),
  });

  useEffect(() => {
    const currentCount = sortedMessages.length;
    const previousCount = previousMessageCountRef.current;
    const messageWasAdded = currentCount > previousCount;
    previousMessageCountRef.current = currentCount;

    if (currentCount === 0) {
      setHasNewMessage(false);
      return;
    }

    if (previousCount === 0) {
      requestAnimationFrame(() => scrollToBottom('auto'));
      return;
    }

    if (!messageWasAdded) {
      return;
    }

    if (isUserNearBottom) {
      setHasNewMessage(false);
      requestAnimationFrame(() => scrollToBottom('smooth'));
      return;
    }

    setHasNewMessage(true);
  }, [isUserNearBottom, sortedMessages.length]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!content.trim() || mutation.isPending) {
      return;
    }
    mutation.mutate();
  }

  function scrollToBottom(behavior: ScrollBehavior = 'smooth') {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  }

  function handleScroll() {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }

    const nearBottom = isNearBottom(container);
    setIsUserNearBottom(nearBottom);
    if (nearBottom) {
      setHasNewMessage(false);
    }
  }

  function showNewMessages() {
    setIsUserNearBottom(true);
    setHasNewMessage(false);
    scrollToBottom('smooth');
  }

  return (
    <section className="flex h-[55vh] max-h-[55vh] min-h-[24rem] min-w-0 flex-col rounded-lg border border-slate-200 bg-white shadow-soft lg:h-full lg:max-h-none lg:min-h-0">
      <header className="shrink-0 border-b border-slate-200 px-4 py-3">
        <h2 className="text-base font-bold text-slate-900">세션 채팅</h2>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="h-full min-h-0 space-y-3 overflow-y-auto bg-slate-50 px-4 py-3"
        >
          {query.isLoading && <p className="text-sm text-slate-500">채팅을 불러오는 중입니다.</p>}
          {query.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{query.error.message}</p>}
          {!query.isLoading && !query.error && sortedMessages.length === 0 && (
            <p className="text-sm text-slate-500">아직 채팅 메시지가 없습니다.</p>
          )}
          {sortedMessages.map((chat) => (
            <article key={chat.chatMessageId} className="rounded-md border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">{chat.senderName}</span>
                <time className="text-xs text-slate-500">{formatDate(chat.createdAt)}</time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{chat.content}</p>
            </article>
          ))}
          <div ref={bottomRef} />
        </div>

        {hasNewMessage && (
          <button
            type="button"
            onClick={showNewMessages}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-blue-600 px-3 py-1 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-700"
          >
            새 메시지 보기
          </button>
        )}
      </div>

      <form onSubmit={submit} className="shrink-0 space-y-2 border-t border-slate-200 p-3">
        <Textarea
          value={content}
          onChange={(event) => setContent(event.target.value.slice(0, CHAT_LIMIT))}
          maxLength={CHAT_LIMIT}
          placeholder="세션 참여자에게 보낼 채팅을 입력하세요"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            {content.length}/{CHAT_LIMIT}
          </span>
          <Button disabled={!content.trim() || mutation.isPending}>{mutation.isPending ? '전송 중' : '전송'}</Button>
        </div>
        {message && <p className="text-sm text-red-700">{message}</p>}
      </form>
    </section>
  );
}

function appendMessage(messages: ChatMessage[], message: ChatMessage) {
  if (messages.some((item) => item.chatMessageId === message.chatMessageId)) {
    return messages;
  }
  return sortMessages([...messages, message]);
}

function sortMessages(messages: ChatMessage[]) {
  return [...messages].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

function isNearBottom(container: HTMLDivElement) {
  return container.scrollHeight - container.scrollTop - container.clientHeight < NEAR_BOTTOM_THRESHOLD;
}
