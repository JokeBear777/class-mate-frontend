import { useEffect, useRef } from 'react';
import type { LocalBlockState, SessionNoteBlock } from './types';

interface Props {
  block: SessionNoteBlock;
  state?: LocalBlockState;
  autoFocus?: boolean;
  isEditingOverride: boolean;
  onChange: (blockId: number, content: string) => void;
  onFocus: (blockId: number) => void;
  onBlur: (blockId: number) => void;
  onDelete: (blockId: number) => void;
  onAcceptServer: (blockId: number) => void;
  onCopyDraft: (blockId: number) => void;
  onStartManualMerge: (blockId: number) => void;
  onOverrideEditing: (blockId: number) => void;
}

export function SessionNoteBlockEditor({
  block,
  state,
  autoFocus = false,
  isEditingOverride,
  onChange,
  onFocus,
  onBlur,
  onDelete,
  onAcceptServer,
  onCopyDraft,
  onStartManualMerge,
  onOverrideEditing,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveStatus = state?.saveStatus ?? 'SAVED';
  const conflict = state?.conflict;
  const presence = state?.editingPresence;
  const isEditedByOther = Boolean(presence);
  const isProtectedByPresence = isEditedByOther && !isEditingOverride;
  const placeholder = block.blockType === 'HEADING' ? '제목을 입력하세요' : '내용을 입력하세요';

  useEffect(() => {
    resizeTextarea(textareaRef.current);
  }, [block.content]);

  useEffect(() => {
    if (autoFocus && !isProtectedByPresence) {
      textareaRef.current?.focus();
    }
  }, [autoFocus, isProtectedByPresence]);

  function allowEditing() {
    onOverrideEditing(block.blockId);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function handleDelete() {
    if (window.confirm('이 문단을 삭제할까요?')) {
      onDelete(block.blockId);
    }
  }

  return (
    <article
      className={`group relative rounded-md border px-2 py-1.5 transition ${
        isEditedByOther ? 'border-amber-200 bg-amber-50/70' : 'border-transparent bg-white hover:border-slate-200 hover:bg-slate-50'
      }`}
    >
      <div className="absolute right-2 top-2 z-10 flex items-center gap-2 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
        {saveStatus !== 'SAVED' && saveStatus !== 'CONFLICT' && (
          <span className={`rounded-full bg-white px-2 py-1 text-xs shadow-sm ring-1 ring-slate-200 ${statusClassName(saveStatus)}`}>
            {statusLabel(saveStatus)}
          </span>
        )}
        <button
          type="button"
          title="문단 삭제"
          aria-label="문단 삭제"
          className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200 hover:text-red-600"
          onClick={handleDelete}
        >
          삭제
        </button>
      </div>

      {isProtectedByPresence && (
        <div className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-semibold">{presence?.editorName || '다른 사용자'}님이 이 문단을 편집 중입니다.</p>
          <p className="mt-1 text-xs">동시에 수정하면 저장 충돌이 발생할 수 있습니다.</p>
          <button
            type="button"
            className="mt-2 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            onClick={allowEditing}
          >
            그래도 수정하기
          </button>
        </div>
      )}

      {isEditingOverride && isEditedByOther && (
        <p className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          다른 사용자가 편집 중인 문단을 함께 수정하고 있습니다.
        </p>
      )}

      <textarea
        ref={textareaRef}
        value={block.content}
        readOnly={isProtectedByPresence}
        onChange={(event) => {
          if (!isProtectedByPresence) {
            onChange(block.blockId, event.target.value);
            resizeTextarea(event.currentTarget);
          }
        }}
        onFocus={() => {
          if (!isProtectedByPresence) {
            onFocus(block.blockId);
          }
        }}
        onBlur={() => {
          if (!isProtectedByPresence || state?.isLocallyEditing) {
            onBlur(block.blockId);
          }
        }}
        placeholder={placeholder}
        rows={1}
        className={`block w-full resize-none overflow-hidden border-0 bg-transparent px-1 py-2 pr-24 text-sm leading-7 text-slate-900 outline-none placeholder:text-slate-400 ${
          block.blockType === 'HEADING' ? 'text-xl font-bold leading-8' : ''
        } ${isProtectedByPresence ? 'cursor-not-allowed text-slate-600' : ''}`}
      />

      {saveStatus === 'ERROR' && (
        <p className="mt-1 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state?.errorMessage || '저장에 실패했습니다. 다시 시도해주세요.'}</p>
      )}

      {conflict && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-semibold">다른 사용자가 먼저 저장했습니다.</p>
              <p className="mt-1 text-xs text-amber-800">
                서버 최신 내용과 내가 작성하던 내용을 확인한 뒤 이어서 편집하세요.
                {conflict.currentUpdatedByName ? ` ${conflict.currentUpdatedByName}님이 저장했습니다.` : ''}
                {conflict.currentUpdatedAt ? ` ${formatDateTime(conflict.currentUpdatedAt)}` : ''}
              </p>
            </div>
            {state?.isMergingConflict && <span className="rounded bg-white px-2 py-1 text-xs font-semibold text-amber-700">직접 합치는 중</span>}
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <ConflictPreview title="서버 최신 내용" content={conflict.currentContent} />
            <ConflictPreview title="내가 작성하던 내용" content={conflict.myDraftContent} />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => onAcceptServer(block.blockId)}>
              서버 최신 내용 사용
            </button>
            <button
              type="button"
              className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200"
              onClick={() => onCopyDraft(block.blockId)}
            >
              내 내용 복사
            </button>
            <button
              type="button"
              className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200"
              onClick={() => onStartManualMerge(block.blockId)}
            >
              직접 합치기
            </button>
            {state?.copyStatus === 'COPIED' && <span className="self-center text-xs font-semibold text-green-700">복사됨</span>}
            {state?.copyStatus === 'FAILED' && <span className="self-center text-xs font-semibold text-red-700">복사 실패</span>}
          </div>
        </div>
      )}
    </article>
  );
}

function ConflictPreview({ title, content }: { title: string; content: string }) {
  return (
    <div className="rounded-md bg-white p-2 ring-1 ring-amber-100">
      <p className="mb-1 text-xs font-semibold text-slate-500">{title}</p>
      <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs leading-5 text-slate-800">{content || '(빈 내용)'}</pre>
    </div>
  );
}

function resizeTextarea(textarea: HTMLTextAreaElement | null) {
  if (!textarea) {
    return;
  }
  textarea.style.height = '0px';
  textarea.style.height = `${Math.max(textarea.scrollHeight, 44)}px`;
}

function statusLabel(status: LocalBlockState['saveStatus']) {
  if (status === 'DIRTY') return '저장 준비 중';
  if (status === 'SAVING') return '저장 중...';
  if (status === 'ERROR') return '저장 실패';
  return '';
}

function statusClassName(status: LocalBlockState['saveStatus']) {
  if (status === 'ERROR') return 'text-red-700';
  if (status === 'SAVING') return 'text-blue-700';
  return 'text-slate-500';
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}
