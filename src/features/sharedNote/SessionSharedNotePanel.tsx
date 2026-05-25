import { Button } from '../../shared/components/Button';
import { SessionNoteBlockEditor } from './SessionNoteBlockEditor';
import { useSessionSharedNote } from './useSessionSharedNote';

export function SessionSharedNotePanel({ sessionId }: { sessionId: string }) {
  const {
    note,
    blocks,
    query,
    localStates,
    overrideEditingBlockIds,
    realtimeStatus,
    createBlock,
    isCreatingBlock,
    isCreatingInitialBlock,
    createdInitialBlockId,
    createBlockErrorMessage,
    deleteBlock,
    isDeletingBlock,
    changeBlockContent,
    startEditing,
    stopEditing,
    acceptServerVersion,
    copyMyDraft,
    startManualMerge,
    overrideEditingWarning,
    refetchSnapshot,
  } = useSessionSharedNote(sessionId);

  return (
    <section className="flex min-h-[28rem] min-w-0 flex-col rounded-lg border border-slate-200 bg-white shadow-soft">
      <header className="shrink-0 border-b border-slate-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">{note?.title || '공동 필기'}</h2>
            <p className="text-xs text-slate-500">자동 저장 · 실시간 연결 {realtimeStatus}</p>
          </div>
          <Button type="button" variant="secondary" className="min-h-9 px-3 py-1.5" onClick={() => refetchSnapshot()}>
            새로고침
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-3">
        {query.isLoading && <p className="text-sm text-slate-500">공동 필기를 불러오는 중입니다.</p>}
        {query.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{query.error.message}</p>}
        {createBlockErrorMessage && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{createBlockErrorMessage}</p>}
        {isCreatingInitialBlock && <p className="text-sm text-slate-500">바로 입력할 수 있는 문단을 준비하는 중입니다.</p>}

        {!query.isLoading && !query.error && !isCreatingInitialBlock && blocks.length === 0 && (
          <div className="rounded-md border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">
            문단이 아직 없습니다. 아래 버튼으로 새 문단을 추가할 수 있습니다.
          </div>
        )}

        {blocks.map((block) => (
          <SessionNoteBlockEditor
            key={block.blockId}
            block={block}
            state={localStates[block.blockId]}
            autoFocus={block.blockId === createdInitialBlockId || (blocks.length === 1 && block.content === '')}
            onChange={changeBlockContent}
            onFocus={startEditing}
            onBlur={stopEditing}
            onDelete={deleteBlock}
            onAcceptServer={acceptServerVersion}
            onCopyDraft={copyMyDraft}
            onStartManualMerge={startManualMerge}
            onOverrideEditing={overrideEditingWarning}
            isEditingOverride={overrideEditingBlockIds.has(block.blockId)}
          />
        ))}

        <div className="flex justify-start pt-1">
          <Button
            type="button"
            variant="secondary"
            className="min-h-8 px-3 py-1 text-xs"
            onClick={createBlock}
            disabled={isCreatingBlock || isCreatingInitialBlock}
          >
            + 문단
          </Button>
        </div>

        {isDeletingBlock && <p className="text-xs text-slate-500">문단을 삭제하는 중입니다.</p>}
      </div>
    </section>
  );
}
