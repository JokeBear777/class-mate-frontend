import { Button } from '../../shared/components/Button';
import type { BlockSaveStatus } from './types';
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
    deleteBlockErrorMessage,
    changeBlockContent,
    startEditing,
    stopEditing,
    acceptServerVersion,
    copyMyDraft,
    startManualMerge,
    overrideEditingWarning,
    refetchSnapshot,
  } = useSessionSharedNote(sessionId);

  const documentSaveStatus = getDocumentSaveStatus(Object.values(localStates).map((state) => state.saveStatus));

  return (
    <section className="flex min-h-[28rem] min-w-0 flex-col rounded-lg border border-slate-200 bg-white shadow-soft">
      <header className="shrink-0 border-b border-slate-200 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">{note?.title || '공동 필기'}</h2>
            <p className="mt-1 text-xs text-slate-500">{realtimeLabel(realtimeStatus)}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-xs font-medium ${documentSaveStatus.className}`}>{documentSaveStatus.label}</span>
            <Button type="button" variant="secondary" className="min-h-9 px-3 py-1.5" onClick={() => refetchSnapshot()}>
              새로고침
            </Button>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-4 py-4">
        <div className="mx-auto min-h-full max-w-3xl rounded-md border border-slate-200 bg-white px-5 py-5 shadow-sm sm:px-8 sm:py-7">
          <div className="space-y-2">
            {query.isLoading && <p className="text-sm text-slate-500">공동 필기를 불러오는 중입니다.</p>}
            {query.error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{query.error.message}</p>}
            {createBlockErrorMessage && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{createBlockErrorMessage}</p>}
            {deleteBlockErrorMessage && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{deleteBlockErrorMessage}</p>}
            {isCreatingInitialBlock && <p className="text-sm text-slate-500">바로 입력할 수 있는 문단을 준비하는 중입니다.</p>}

            {!query.isLoading && !query.error && !isCreatingInitialBlock && blocks.length === 0 && (
              <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                아직 작성된 내용이 없습니다. 아래에서 문단을 추가해 시작할 수 있습니다.
              </div>
            )}

            <div className="space-y-1">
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
            </div>

            <div className="pt-4">
              <Button
                type="button"
                variant="secondary"
                className="min-h-8 px-3 py-1.5 text-sm"
                onClick={createBlock}
                disabled={isCreatingBlock || isCreatingInitialBlock}
              >
                + 문단
              </Button>
            </div>

            {isDeletingBlock && <p className="text-xs text-slate-500">문단을 삭제하는 중입니다.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

function getDocumentSaveStatus(statuses: BlockSaveStatus[]) {
  if (statuses.includes('CONFLICT')) {
    return { label: '충돌 확인 필요', className: 'text-amber-700' };
  }
  if (statuses.includes('ERROR')) {
    return { label: '저장 실패', className: 'text-red-700' };
  }
  if (statuses.includes('SAVING')) {
    return { label: '저장 중...', className: 'text-blue-700' };
  }
  if (statuses.includes('DIRTY')) {
    return { label: '저장 준비 중...', className: 'text-slate-600' };
  }
  return { label: '모든 변경사항 저장됨', className: 'text-slate-500' };
}

function realtimeLabel(status: string) {
  if (status === 'connected') {
    return '실시간 공동 편집 연결됨';
  }
  if (status === 'connecting') {
    return '실시간 공동 편집 연결 중';
  }
  if (status === 'error') {
    return '실시간 연결을 다시 확인하는 중';
  }
  return '공동 필기';
}
