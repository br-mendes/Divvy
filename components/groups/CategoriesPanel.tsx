'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Notice } from '@/components/common/Notice';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { loadCategoryRows, requestCategoryApi } from '@/lib/categoryRequests';
import { categoryArchiveDestination, categoryDeletionUnconfirmed, categoryDisplayRows, categoryPanelView, type CategoryDisplayOrder, type CategoryVisibility } from '@/lib/categoryPanelView';
import { categoryEditReceipt, currentCategoryDraft } from '@/lib/categoryEditRecovery';
import { categoryEditPatch, categoryInputColor } from '@/lib/categoryEdit';
import { categoryMoveOptions } from '@/lib/categoryInteractionView';
import { categorySwapAt } from '@/lib/categoryReorder';
import { createMutationGate } from '@/lib/mutationGate';
import { categoryPresetColors, categoryRevealFilters, createdCategoryId, hiddenCategoryResults } from '@/lib/categoryDailyUse';

function CategoryColorPresets({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled: boolean }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-1">
    {categoryPresetColors.map(({ label, hex }) =>
      <button key={hex} type="button" title={label} aria-label={label} disabled={disabled}
        aria-pressed={value.toLowerCase() === hex} onClick={() => onChange(hex)}
        className="inline-flex h-9 w-9 items-center justify-center rounded border bg-white aria-pressed:border-black aria-pressed:ring-2 aria-pressed:ring-gray-400">
        <span aria-hidden className="h-4 w-4 rounded-full border border-black/25" style={{ backgroundColor: hex }} />
      </button>)}
  </div>;
}

function CategoryDraftPreview({ name, color }: { name: string; color: string | null }) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-xs text-gray-600">
      <span>Prévia:</span>
      <span className="inline-flex min-w-0 items-center gap-2 rounded border px-2 py-1">
        {color !== null && <span aria-hidden className="h-3 w-3 shrink-0 rounded-full border border-black/25" style={{ backgroundColor: color }} />}
        <span className="break-all">{name.trim() || 'Nome da categoria'}</span>
        {color === null && <span className="shrink-0">· Sem cor</span>}
      </span>
    </p>
  );
}

type Category = {
  id: string;
  divvyid: string;
  name: string;
  slug: string | null;
  icon: string | null;
  color: string | null;
  sortorder: number | null;
  isarchived: boolean;
  createdat: string;
  updatedat: string;
};

type NoticeState =
  | { type: 'success' | 'error' | 'info'; message: string }
  | null;

function friendlyError(raw: any) {
  const msg = String(raw?.error ?? raw?.message ?? raw ?? 'Erro inesperado');

  // Postgres unique constraint (comum para UNIQUE(divvyid,name))
  if (msg.toLowerCase().includes('duplicate key') || msg.toLowerCase().includes('unique')) {
    return 'Já existe uma categoria com esse nome neste grupo.';
  }

  // RLS / permissão
  if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('rls') || msg.toLowerCase().includes('forbidden')) {
    return 'Você não tem permissão para executar essa ação.';
  }

  return msg;
}

export function CategoriesPanel({ divvyId }: { divvyId: string }) {
  const panelId = useId();
  const createNameId = panelId + '-new-name';
  const orderingHelpId = panelId + '-ordering-help';
  const [items, setItems] = useState<Category[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const write = useRef(createMutationGate());
  const currentLoad = useRef<AbortController | null>(null);
  const reloadButton = useRef<HTMLButtonElement>(null);
  const restoreReloadFocus = useRef(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  const [visibility, setVisibility] = useState<CategoryVisibility>('active');
  const [displayOrder, setDisplayOrder] = useState<CategoryDisplayOrder>('manual');
  const [archiveReceipt, setArchiveReceipt] = useState<{ id: string; archived: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [revealRow, setRevealRow] = useState<string | null>(null);
  const archiveLink = useRef<HTMLButtonElement | null>(null);
  const [archiveFocus, setArchiveFocus] = useState(false);
  const focusedRow = useRef<HTMLDivElement | null>(null);

  // create
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string | null>('#64748b');
  const [creating, setCreating] = useState(false);

  // inline edit
  const editOriginal = useRef<Category | null>(null);
  const [returnToEdit, setReturnToEdit] = useState<string | null>(null);
  const editAction = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editConflict, setEditConflict] = useState<Category | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string | null>(null);
  const [editColorChanged, setEditColorChanged] = useState(false);

  // row busy (prevenir spam de clique)
  const [busyId, setBusyId] = useState<string | null>(null);

  const [confirm, setConfirm] = useState<{ action: 'archive' | 'delete'; cat: Category } | null>(null);

  const sorted = useMemo(() => {
    return items.slice().sort((a, b) => {
      const ao = a.sortorder ?? 0;
      const bo = b.sortorder ?? 0;
      if (ao !== bo) return ao - bo;
      return a.name.localeCompare(b.name);
    });
  }, [items]);

  const { active, archived, showActive, showArchived, activeMatches: visibleActive,
    archivedMatches: visibleArchived, activePosition, shownCount } =
    useMemo(() => categoryPanelView(sorted, query, visibility), [sorted, query, visibility]);
  const hasQuery = query.trim() !== '';
  const sectionCount = (matches: number, total: number) => hasLoaded ? ` (${hasQuery ? `${matches} de ${total}` : total})` : '';
  const archiveDestination = categoryArchiveDestination(items, archiveReceipt, visibility);
  const manualOrder = displayOrder === 'manual';
  const activeDisplayRows = useMemo(() => categoryDisplayRows(visibleActive, displayOrder), [visibleActive, displayOrder]);
  const archivedDisplayRows = useMemo(() => categoryDisplayRows(visibleArchived, displayOrder), [visibleArchived, displayOrder]);
  const hidden = hiddenCategoryResults(visibility, visibleActive.length, visibleArchived.length);

  const endpoint = '/api/groups/' + encodeURIComponent(divvyId) + '/categories';
  const requestPending = loading || creating || busyId !== null;
  const locked = requestPending || loadError !== null;

  useEffect(() => {
    if (requestPending || !revealRow) return;
    if (!locked && focusedRow.current) focusedRow.current.focus();
    else searchRef.current?.focus();
    setRevealRow(null);
  }, [locked, requestPending, revealRow]);

  useEffect(() => {
    if (requestPending || !archiveFocus) return;
    if (!locked && archiveLink.current) archiveLink.current.focus();
    else if (!locked && archiveReceipt) setRevealRow(archiveReceipt.id);
    else searchRef.current?.focus();
    setArchiveFocus(false);
  }, [requestPending, locked, archiveFocus, archiveReceipt]);

  useEffect(() => {
    if (requestPending || editingId || !returnToEdit) return;
    if (!locked && editAction.current) editAction.current.focus();
    else searchRef.current?.focus();
    setReturnToEdit(null);
  }, [requestPending, locked, editingId, returnToEdit]);

  useEffect(() => {
    if (requestPending || !restoreReloadFocus.current) return;
    restoreReloadFocus.current = false;
    reloadButton.current?.focus();
  }, [requestPending]);

  async function load() {
    currentLoad.current?.abort();
    const controller = new AbortController();
    currentLoad.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await loadCategoryRows(endpoint, controller.signal);
      if (controller.signal.aborted) return;
      const refreshed = rows as Category[];
      setItems(refreshed);
      setHasLoaded(true);
      if (editOriginal.current) {
        const draft = currentCategoryDraft(editOriginal.current, refreshed);
        if (draft.kind === 'unavailable') {
          cancelEdit();
          setNotice({type:'info',message:'A categoria não está mais ativa na lista. A edição foi encerrada sem reenviar o rascunho.'});
        } else if (draft.kind === 'changed') {
          setEditConflict(draft.current);
          const next = categoryRevealFilters(draft.current.name, query, visibility);
          setQuery(next.query);
          setVisibility(next.visibility);
        } else {
          setEditConflict(null);
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(friendlyError(error));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => currentLoad.current?.abort();
  }, [divvyId]);

  async function mutate(id: string | null, action: () => Promise<void>, refreshOnError = false) {
    if (locked) return;
    const finish = write.current.begin();
    if (!finish) return;
    if (id === null) setCreating(true);
    else setBusyId(id);
    setNotice(null);
    setArchiveReceipt(null);
    try {
      await action();
      await load();
    } catch (error) {
      setNotice({type:'error', message:friendlyError(error)});
      if (id && !editingId) setRevealRow(id);
      if (refreshOnError) await load();
    } finally {
      finish();
      setBusyId(null);
      setCreating(false);
    }
  }

  function jsonRequest(url: string, method: 'POST' | 'PATCH', body: unknown) {
    return requestCategoryApi(url, {method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  }

  async function createCategory() {
    const name = newName.trim();
    if (!name) {
      setNotice({type:'error', message:'Informe um nome para a categoria.'});
      return;
    }
    await mutate(null, async()=>{
      const result = await jsonRequest(endpoint, 'POST', {
        name, color: newColor || null,
        sortorder: Math.min(2147483647, (sorted[sorted.length - 1]?.sortorder ?? 0) + 10),
      });
      const created = createdCategoryId(result, divvyId, name);
      if (!created) throw new Error('A criação não pôde ser confirmada. Confira a lista atualizada antes de reenviar.');
      const next = categoryRevealFilters(name, query, visibility);
      setQuery(next.query);
      setVisibility(next.visibility);
      setRevealRow(created);
      setNewName('');
      setNewColor('#64748b');
      setNotice({type:'success',message:'Categoria criada.'});
    }, true);
  }

  function startEdit(c: Category) {
    editOriginal.current = c;
    setEditingId(c.id);
    setEditConflict(null);
    setEditName(c.name);
    setEditColor(c.color == null ? null : categoryInputColor(c.color));
    setEditColorChanged(false);
    setArchiveReceipt(null);
    setNotice(null);
  }

  function cancelEdit() {
    if (editOriginal.current) setReturnToEdit(editOriginal.current.id);
    editOriginal.current = null;
    setEditingId(null);
    setEditConflict(null);
    setEditName('');
    setEditColor(null);
    setEditColorChanged(false);
  }

  async function saveEdit(categoryId: string) {
    if (locked || editConflict) return;
    const name = editName.trim();
    if (!name) {
      setNotice({type:'error',message:'O nome não pode ser vazio.'});
      return;
    }
    const original = editOriginal.current;
    if (!original || original.id !== categoryId) {
      setNotice({type:'error',message:'A categoria não pôde ser editada. Recarregue a lista.'});
      return;
    }
    const patch = categoryEditPatch(original, name, editColor, editColorChanged);
    if (!Object.keys(patch).length) { cancelEdit(); return; }
    await mutate(categoryId,async()=>{
      const result = await jsonRequest(endpoint+'/'+encodeURIComponent(categoryId),'PATCH',patch);
      if (!categoryEditReceipt(result, categoryId, divvyId, patch)) {
        throw new Error('A edição não foi confirmada. Confira a lista atualizada antes de reenviar.');
      }
      if (patch.name) {
        const next = categoryRevealFilters(patch.name, query, visibility);
        setQuery(next.query);
        setVisibility(next.visibility);
      }
      cancelEdit();
      setNotice({type:'success',message:'Categoria atualizada.'});
    }, true);
  }

  async function toggleArchive(c: Category) {
    await mutate(c.id,async()=>{
      const patch = {isarchived:!c.isarchived};
      const result = await jsonRequest(endpoint+'/'+encodeURIComponent(c.id),'PATCH',patch);
      if (!categoryEditReceipt(result,c.id,divvyId,patch)) {
        throw new Error('A alteração de situação não foi confirmada. Confira a lista atualizada antes de tentar novamente.');
      }
      setArchiveReceipt({ id: c.id, archived: !c.isarchived });
      setArchiveFocus(true);
      setNotice({type:'success',message:c.isarchived?'Categoria desarquivada.':'Categoria arquivada.'});
    },true);
  }

  async function removeCategoryConfirmed(c: Category) {
    await mutate(c.id,async()=>{
      try {
        await requestCategoryApi(endpoint+'/'+encodeURIComponent(c.id),{method:'DELETE'});
      } catch {
        throw new Error(categoryDeletionUnconfirmed(c.name));
      }
      setRevealRow(c.id);
      setNotice({type:'success',message:'Categoria excluída.'});
    },true);
  }

  async function move(categoryId: string, dir: 'up' | 'down') {
    if (hasQuery || !manualOrder) return;
    const swap = categorySwapAt(active, active.findIndex(x => x.id === categoryId), dir);
    if (!swap) return;
    await mutate(categoryId,async()=>{
      await jsonRequest(endpoint+'/reorder','POST',swap);
      setRevealRow(categoryId);
      setNotice({type:'success',message:`“${active.find(row => row.id === categoryId)?.name ?? 'Categoria'}” movida ${dir === 'up' ? 'para cima' : 'para baixo'}.`});
    },true);
  }

  return (
    <div className="space-y-4">
      {notice && (
        <Notice type={notice.type} message={notice.message} onClose={() => { setNotice(null); setArchiveReceipt(null); }} />
      )}

      {!locked && !editingId && archiveDestination && (
        <button ref={archiveLink} className="rounded border px-3 py-1 text-sm" type="button" onClick={() => {
          const category = items.find(row => row.id === archiveReceipt?.id);
          if (category) {
            setQuery(categoryRevealFilters(category.name, query, 'all').query);
            setRevealRow(category.id);
          }
          setVisibility(archiveDestination);
          setArchiveReceipt(null);
        }}>
          {archiveDestination === 'archived' ? 'Ver nas categorias arquivadas' : 'Ver nas categorias ativas'}
        </button>
      )}

      {loading && <p role="status">Carregando categorias…</p>}
      {loadError && <p role="alert" className="text-sm text-red-700">Falha ao carregar categorias: {loadError} Recarregue a lista para voltar a editar.</p>}

      {/* Create */}
      <div className="border rounded p-4 space-y-2">
        <h3 className="font-semibold">Criar categoria</h3>

        <div className="grid gap-2 md:grid-cols-3 items-end">
          <div className="md:col-span-2">
            <label htmlFor={createNameId} className="block text-xs opacity-70 mb-1">Nome</label>
            <input
              className="border rounded px-3 py-2 w-full"
              id={createNameId}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex.: Mercado"
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || locked || e.key !== 'Enter') return;
                e.preventDefault();
                void createCategory();
              }}
            />
          </div>

          <div>
            <div className="text-xs opacity-70 mb-1">Cor</div>
            <input
              className="border rounded px-3 py-2 w-full"
              type="color"
              value={categoryInputColor(newColor)}
              onChange={(e) => setNewColor(e.target.value)}
              aria-label="Cor da categoria"
              disabled={locked}
            />
          </div>
          <div className="md:col-span-3">
            <CategoryColorPresets label="Sugestões de cor para a nova categoria" value={newColor ?? ''} onChange={setNewColor} disabled={locked} />
            <button className="mt-2 rounded border px-3 py-1 text-sm aria-pressed:bg-gray-100" type="button"
              aria-pressed={newColor === null} onClick={() => setNewColor(null)} disabled={locked}>Sem cor</button>
            <div className="mt-2"><CategoryDraftPreview name={newName} color={newColor} /></div>
          </div>

          <button
            className="border rounded px-4 py-2 md:col-span-3"
            onClick={createCategory}
            disabled={locked}
            type="button"
          >
            {creating ? 'Criando...' : 'Adicionar'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <label className="text-sm flex flex-wrap items-center gap-2">
            Exibir
            <select className="rounded border px-3 py-1" value={visibility} disabled={!!editingId}
              onChange={event => setVisibility(event.currentTarget.value as CategoryVisibility)}>
              <option value="active">Ativas ({active.length})</option>
              <option value="archived">Arquivadas ({archived.length})</option>
              <option value="all">Todas ({sorted.length})</option>
            </select>
          </label>

          <label className="flex flex-wrap items-center gap-2 text-sm">
            Ordem de exibição
            <select className="rounded border px-3 py-1" value={displayOrder} disabled={!!editingId}
              onChange={event => setDisplayOrder(event.currentTarget.value as CategoryDisplayOrder)}>
              <option value="manual">Ordem do grupo</option>
              <option value="name-asc">Nome: A a Z</option>
              <option value="name-desc">Nome: Z a A</option>
            </select>
          </label>

          <button ref={reloadButton} className="border rounded px-3 py-1" onClick={() => { restoreReloadFocus.current = true; void load(); }} disabled={requestPending} type="button">
            Recarregar
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <label className="block max-w-md text-sm font-medium">Buscar categorias
          <input ref={searchRef} className="mt-1 block w-full rounded border px-3 py-2" type="search" value={query}
            placeholder="Nome da categoria" disabled={!!editingId} onChange={event => setQuery(event.target.value)} />
        </label>
        {hasQuery && <button className="rounded border px-3 py-1" type="button" disabled={!!editingId}
          onClick={() => { setQuery(''); searchRef.current?.focus(); }}>Limpar busca</button>}
        {hasQuery && !loading && !loadError && <p role="status" className="text-sm text-gray-600">
          {shownCount} {shownCount === 1 ? 'categoria exibida' : 'categorias exibidas'}.
        </p>}
        {hasQuery && !loading && !loadError && hidden && <button type="button"
          className="rounded border px-3 py-1 text-sm underline" disabled={!!editingId}
          onClick={() => setVisibility('all')}>
          {hidden.count} {hidden.visibility === 'archived'
            ? (hidden.count === 1 ? 'resultado arquivado' : 'resultados arquivados')
            : (hidden.count === 1 ? 'resultado ativo' : 'resultados ativos')}: mostrar na busca
        </button>}
      </div>

      {/* Active */}
      {showActive && <div className="border rounded p-4 space-y-3">
        <h3 className="font-semibold">Categorias ativas{sectionCount(visibleActive.length, active.length)}</h3>
        <p id={orderingHelpId} className="text-xs opacity-70">{!manualOrder ? 'A ordem por nome só muda a exibição. Selecione Ordem do grupo para mover categorias.' : hasQuery ? 'Limpe a busca para reordenar as categorias.' : 'As setas trocam posições de categorias vizinhas com ordens definidas e sem empate.'}</p>

        {visibleActive.length === 0 ? (
          !loading && !loadError && <div className="opacity-70">{hasQuery ? 'Nenhuma categoria ativa corresponde à busca.' : 'Nenhuma categoria ativa.'}</div>
        ) : (
          <div className="space-y-2">
            {activeDisplayRows.map((c) => {
              const position = activePosition.get(c.id);
              const index = (position ?? 0) - 1;
              const movement = categoryMoveOptions(active, index);
              const movementHint = manualOrder && !hasQuery ? movement.hint : null;
              const rowHelpId = panelId + '-movement-' + c.id;
              const movementHelp = movementHint ? orderingHelpId + ' ' + rowHelpId : orderingHelpId;
              const isEditing = editingId === c.id;
              const rowBusy = busyId === c.id;

              return (
                <div key={c.id} ref={revealRow === c.id ? focusedRow : undefined} tabIndex={-1}
                  className="flex flex-col gap-3 rounded border p-3 focus-visible:ring-2 focus-visible:ring-gray-600 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex items-center gap-3">
                    <div
                      className="w-3 h-3 rounded"
                      style={{ backgroundColor: c.color ?? 'transparent', border: c.color == null ? '1px solid #64748b' : undefined }}
                      aria-hidden
                    />
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          className="border rounded px-3 py-2"
                          aria-label="Nome da categoria em edição"
                          value={editName}
                          disabled={rowBusy}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === 'Enter' && !locked) {
                              e.preventDefault();
                              void saveEdit(c.id);
                            }
                            if (e.key === 'Escape' && !write.current.busy) cancelEdit();
                          }}
                          autoFocus
                        />
                        <input
                          className="border rounded px-3 py-2"
                          type="color"
                          value={categoryInputColor(editColor)}
                          onChange={(e) => { setEditColor(e.target.value); setEditColorChanged(true); }}
                          aria-label="Cor da categoria em edição"
                          disabled={locked}
                        />
                        <CategoryColorPresets label="Sugestões de cor para a categoria em edição" value={editColor ?? ''}
                          onChange={(color) => { setEditColor(color); setEditColorChanged(true); }} disabled={locked} />
                        <button className="rounded border px-3 py-1 text-sm aria-pressed:bg-gray-100" type="button"
                          aria-pressed={editColor === null} onClick={() => { setEditColor(null); setEditColorChanged(true); }} disabled={locked}>Sem cor</button>
                        <div className="w-full"><CategoryDraftPreview name={editName} color={editColor} /></div>
                        {editConflict && <div className="w-full space-y-2 rounded border border-amber-300 p-2">
                          <p role="alert" className="text-sm">A categoria mudou desde o início da edição. Versão atual: “{editConflict.name}”.</p>
                          <button type="button" disabled={locked}
                            className="rounded border px-3 py-1 text-sm"
                            onClick={() => startEdit(editConflict)}>Descartar rascunho e carregar versão atual</button>
                        </div>}
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <div className="break-words font-medium">{c.name}</div>
                        <div className="text-xs opacity-70">Posição na lista ativa: {position} de {active.length}{c.sortorder == null ? ' · sem número de ordem' : ''}</div>
                        {movementHint && <p id={rowHelpId} className="mt-1 text-xs text-gray-600">{movementHint}</p>}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      className="border rounded px-3 py-1"
                      onClick={() => move(c.id, 'up')}
                      title="Subir"
                      aria-label={`Subir ${c.name}`}
                      aria-describedby={isEditing ? orderingHelpId : movementHelp}
                      type="button"
                      disabled={!manualOrder || hasQuery || locked || !!editingId || !movement.up}
                    >
                      ↑
                    </button>
                    <button
                      className="border rounded px-3 py-1"
                      onClick={() => move(c.id, 'down')}
                      title="Descer"
                      aria-label={`Descer ${c.name}`}
                      aria-describedby={isEditing ? orderingHelpId : movementHelp}
                      type="button"
                      disabled={!manualOrder || hasQuery || locked || !!editingId || !movement.down}
                    >
                      ↓
                    </button>

                    {isEditing ? (
                      <>
                        <button
                          className="border rounded px-3 py-1"
                          onClick={() => saveEdit(c.id)}
                          type="button"
                          disabled={locked || editConflict !== null}
                        >
                          {rowBusy ? 'Salvando...' : 'Salvar'}
                        </button>
                        <button className="border rounded px-3 py-1" onClick={cancelEdit} disabled={requestPending} type="button">
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="border rounded px-3 py-1"
                          ref={returnToEdit === c.id ? editAction : undefined}
                          onClick={() => startEdit(c)}
                          type="button"
                          disabled={locked || !!editingId}
                        >
                          Editar
                        </button>
                        <button
                          className="border rounded px-3 py-1"
                          onClick={() => setConfirm({ action: 'archive', cat: c })}
                          type="button"
                          disabled={locked || !!editingId}
                        >
                          {rowBusy ? '...' : 'Arquivar'}
                        </button>
                        <button
                          className="border rounded px-3 py-1"
                          onClick={() => setConfirm({ action: 'delete', cat: c })}
                          type="button"
                          disabled={locked || !!editingId}
                        >
                          Excluir
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>}

      {/* Archived */}
      {showArchived && (
        <div className="border rounded p-4 space-y-3">
          <h3 className="font-semibold">Categorias arquivadas{sectionCount(visibleArchived.length, archived.length)}</h3>
          <p className="text-xs text-gray-600">Não aparecem na lista de categorias ativas. Desarquive uma categoria para voltar a usá-la.</p>

          {visibleArchived.length === 0 ? (
            !loading && !loadError && <div className="opacity-70">{hasQuery ? 'Nenhuma categoria arquivada corresponde à busca.' : 'Nenhuma categoria arquivada.'}</div>
          ) : (
            <div className="space-y-2">
              {archivedDisplayRows.map((c) => {
                const rowBusy = busyId === c.id;

                return (
                  <div key={c.id} ref={revealRow === c.id ? focusedRow : undefined} tabIndex={-1}
                    className="flex flex-col gap-3 rounded border bg-gray-50 p-3 focus-visible:ring-2 focus-visible:ring-gray-600 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex items-center gap-3">
                      <div
                        className="w-3 h-3 rounded"
                        style={{ backgroundColor: c.color ?? 'transparent', border: c.color == null ? '1px solid #64748b' : undefined }}
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <div className="break-words font-medium">{c.name}</div>
                        <div className="text-xs opacity-70">arquivada</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        className="border rounded px-3 py-1"
                        onClick={() => toggleArchive(c)}
                        type="button"
                        disabled={locked || !!editingId}
                      >
                        {rowBusy ? '...' : 'Desarquivar'}
                      </button>
                      <button
                        className="border rounded px-3 py-1"
                        onClick={() => setConfirm({ action: 'delete', cat: c })}
                        type="button"
                        disabled={locked || !!editingId}
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.action === 'archive' ? 'Arquivar categoria' : 'Excluir categoria'}
        description={confirm?.action === 'archive'
          ? `Arquivar “${confirm.cat.name}”? Ela sai da lista ativa, mas pode ser desarquivada depois.`
          : confirm
            ? `Excluir “${confirm.cat.name}”? ${confirm.cat.isarchived ? 'Se você só quer mantê-la fora da lista ativa, deixe-a arquivada.' : 'Se a intenção é só ocultá-la da lista ativa, escolha Arquivar em vez de excluir.'}`
            : undefined}
        confirmText={confirm?.action === 'archive' ? 'Arquivar' : 'Excluir'}
        cancelText="Cancelar"
        danger={confirm?.action === 'delete'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const action = confirm;
          setConfirm(null);
          if (action?.action === 'archive') void toggleArchive(action.cat);
          if (action?.action === 'delete') void removeCategoryConfirmed(action.cat);
        }}
      />

      <p className="text-xs opacity-70">
        Atalhos: no campo de edição, <b>Enter</b> salva e <b>Esc</b> cancela.
      </p>
    </div>
  );
}
