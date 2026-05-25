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
  const placeholder = block.blockType === 'HEADING' ? '제목을 입력하세요' : '공동 필기를 입력하세요';

  useEffect(() => {
    if (autoFocus && !isProtectedByPresence) {
      textareaRef.current?.focus();
    }
  }, [autoFocus, isProtectedByPresence]);

  function allowEditing() {
    onOverrideEditing(block.blockId);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  return (
    <article
      className={`rounded-md border bg-white p-3 transition ${
        isEditedByOther ? 'border-amber-300 shadow-sm ring-1 ring-amber-100' : 'border-slate-200'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">{block.blockType}</span>
          {isEditedByOther && (
            <span className="rounded bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">
              {presence?.editorName}님이 편집 중
            </span>
          )}
          {isEditingOverride && isEditedByOther && <span className="text-xs font-semibold text-amber-700">수정 중복 허용됨</span>}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>{statusLabel(saveStatus)}</span>
          <span>v{block.version}</span>
          <button type="button" className="font-semibold text-red-600 hover:text-red-700" onClick={() => onDelete(block.blockId)}>
            삭제
          </button>
        </div>
      </div>

      {isProtectedByPresence && (
        <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">{presence?.editorName}님이 이 문단을 편집 중입니다.</p>
          <p className="mt-1">동시에 수정하면 저장 충돌이 발생할 수 있습니다.</p>
          <button
            type="button"
            className="mt-3 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            onClick={allowEditing}
          >
            그래도 수정하기
          </button>
        </div>
      )}

      <textarea
        ref={textareaRef}
        value={block.content}
        readOnly={isProtectedByPresence}
        onChange={(event) => {
          if (!isProtectedByPresence) {
            onChange(block.blockId, event.target.value);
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
        className={`min-h-28 w-full resize-y rounded-md border px-3 py-2 text-sm leading-6 text-slate-900 outline-none transition ${
          isProtectedByPresence
            ? 'cursor-not-allowed border-amber-200 bg-amber-50 text-slate-600'
            : 'border-slate-200 bg-slate-50 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100'
        }`}
      />

      {saveStatus === 'ERROR' && (
        <p className="mt-2 rounded-md bg-red-50 p-2 text-sm text-red-700">{state?.errorMessage || '저장 실패. 다시 시도해주세요.'}</p>
      )}

      {conflict && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-semibold">다른 사용자가 먼저 저장했습니다.</p>
              <p className="mt-1 text-xs text-amber-800">
                요청 버전 v{conflict.requestVersion}, 서버 최신 v{conflict.currentVersion}
                {conflict.currentUpdatedByName ? ` · ${conflict.currentUpdatedByName}` : ''}
                {conflict.currentUpdatedAt ? ` · ${formatDateTime(conflict.currentUpdatedAt)}` : ''}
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

function statusLabel(status: LocalBlockState['saveStatus']) {
  if (status === 'DIRTY') return '저장 대기';
  if (status === 'SAVING') return '저장 중...';
  if (status === 'CONFLICT') return '다른 사용자가 먼저 저장했습니다.';
  if (status === 'ERROR') return '저장 실패. 다시 시도해주세요.';
  return '저장됨';
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}
