import { Button } from '../../shared/components/Button';
import { SessionNoteBlockEditor } from './SessionNoteBlockEditor';
import { useSessionSharedNote } from './useSessionSharedNote';

export function SessionSharedNotePanel({ sessionId }: { sessionId: string }) {
  const {
    note,
    blocks,
    query,
    localStates,
    realtimeStatus,
    createBlock,
    isCreatingBlock,
    deleteBlock,
    isDeletingBlock,
    changeBlockContent,
    startEditing,
    stopEditing,
    retryUnsavedDraft,
    acceptServerVersion,
    refetchSnapshot,
  } = useSessionSharedNote(sessionId);

  return (
    <section className="flex min-h-[28rem] min-w-0 flex-col rounded-lg border border-slate-200 bg-white shadow-soft">
      <header className="shrink-0 border-b border-slate-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">{note?.title || '공동 필기'}</h2>
            <p className="text-xs text-slate-500">REST snapshot 기준 · WS {realtimeStatus}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" className="min-h-9 px-3 py-1.5" onClick={() => refetchSnapshot()}>
              새로고침
            </Button>
            <Button type="button" className="min-h-9 px-3 py-1.5" onClick={createBlock} disabled={isCreatingBlock}>
              블록 추가
            </Button>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-3">
        {query.isLoading && <p className="text-sm text-slate-500">공동 필기를 불러오는 중입니다.</p>}
        {query.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{query.error.message}</p>}
        {!query.isLoading && !query.error && blocks.length === 0 && (
          <div className="rounded-md border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">
            아직 공동 필기 블록이 없습니다.
          </div>
        )}
        {blocks.map((block) => (
          <SessionNoteBlockEditor
            key={block.blockId}
            block={block}
            state={localStates[block.blockId]}
            onChange={changeBlockContent}
            onFocus={startEditing}
            onBlur={stopEditing}
            onDelete={deleteBlock}
            onRetryDraft={retryUnsavedDraft}
            onAcceptServer={acceptServerVersion}
          />
        ))}
        {isDeletingBlock && <p className="text-xs text-slate-500">블록을 삭제하는 중입니다.</p>}
      </div>
    </section>
  );
}
