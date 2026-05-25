import { useEffect, useRef } from 'react';
import type { LocalBlockState, SessionNoteBlock } from './types';

interface Props {
  block: SessionNoteBlock;
  state?: LocalBlockState;
  autoFocus?: boolean;
  onChange: (blockId: number, content: string) => void;
  onFocus: (blockId: number) => void;
  onBlur: (blockId: number) => void;
  onDelete: (blockId: number) => void;
  onRetryDraft: (blockId: number) => void;
  onAcceptServer: (blockId: number) => void;
}

export function SessionNoteBlockEditor({
  block,
  state,
  autoFocus = false,
  onChange,
  onFocus,
  onBlur,
  onDelete,
  onRetryDraft,
  onAcceptServer,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveStatus = state?.saveStatus ?? 'SAVED';
  const placeholder = block.blockType === 'HEADING' ? '제목을 입력하세요.' : '공동 필기를 입력하세요.';

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  return (
    <article className="rounded-md border border-slate-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">{block.blockType}</span>
          {state?.editingBy && <span className="text-xs font-medium text-blue-700">{state.editingBy} 편집 중</span>}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>{statusLabel(saveStatus)}</span>
          <span>v{block.version}</span>
          <button type="button" className="font-semibold text-red-600 hover:text-red-700" onClick={() => onDelete(block.blockId)}>
            삭제
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        value={block.content}
        onChange={(event) => onChange(block.blockId, event.target.value)}
        onFocus={() => onFocus(block.blockId)}
        onBlur={() => onBlur(block.blockId)}
        placeholder={placeholder}
        className="min-h-28 w-full resize-y rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
      />

      {saveStatus === 'ERROR' && (
        <p className="mt-2 rounded-md bg-red-50 p-2 text-sm text-red-700">{state?.errorMessage || '저장에 실패했습니다.'}</p>
      )}

      {saveStatus === 'CONFLICT' && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">다른 사용자가 먼저 저장했습니다.</p>
          <p className="mt-1">최신 서버 내용과 작성 중이던 내용을 보존했습니다. 내용을 확인한 뒤 다시 적용할 수 있습니다.</p>
          {state?.unsavedDraft && (
            <div className="mt-2 rounded-md bg-white p-2">
              <p className="mb-1 text-xs font-semibold text-slate-500">내 작성 내용</p>
              <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-700">{state.unsavedDraft}</pre>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => onRetryDraft(block.blockId)}>
              내 내용 다시 적용
            </button>
            <button type="button" className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200" onClick={() => onAcceptServer(block.blockId)}>
              서버 내용 유지
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function statusLabel(status: LocalBlockState['saveStatus']) {
  if (status === 'DIRTY') return '저장 대기';
  if (status === 'SAVING') return '저장 중';
  if (status === 'CONFLICT') return '충돌';
  if (status === 'ERROR') return '저장 실패';
  return '저장됨';
}
