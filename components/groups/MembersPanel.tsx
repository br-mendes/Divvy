'use client';

import { useId, useRef, useState } from 'react';
import { createMutationGate } from '@/lib/mutationGate';
import { readMemberRemoval, verifyMemberGone } from '@/lib/memberRemoval';
import { useCollectionRead } from './useCollectionRead';

type Member = {
  id: string;
  userid: string;
  email: string | null;
  role: string;
  joinedat: string | null;
};

const memberRoles = {
  owner: 'Responsável',
  admin: 'Administrador',
  member: 'Membro',
  unknown: 'Não informada',
} as const;

type MemberRole = keyof typeof memberRoles;
type RoleFilter = 'all' | MemberRole;

function memberRoleKey(role: string): MemberRole {
  const normalized = role?.trim().toLowerCase();
  return normalized === 'owner' || normalized === 'admin' || normalized === 'member' ? normalized : 'unknown';
}

function memberRoleLabel(role: string) {
  return memberRoles[memberRoleKey(role)];
}

function normalizeMemberSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function MembersPanel({ divvyId }: { divvyId: string }) {
  const { state, reload } = useCollectionRead<Member>(`/api/groups/${divvyId}`, 'members');

  const searchId = useId();
  const [search, setSearch] = useState({ divvyId, value: '' });
  const [roleSelection, setRoleSelection] = useState<{ divvyId: string; value: RoleFilter }>({ divvyId, value: 'all' });
  const roleFilter = roleSelection.divvyId === divvyId ? roleSelection.value : 'all';
  const query = search.divvyId === divvyId ? search.value : '';
  const terms = normalizeMemberSearch(query).split(/\s+/).filter(Boolean);
  const members = state.kind === 'ready' ? state.rows : [];
  const roleCounts: Record<MemberRole, number> = { owner: 0, admin: 0, member: 0, unknown: 0 };
  const matching = members.filter((member) => {
    const searchText = normalizeMemberSearch([member.email, memberRoleLabel(member.role), member.role].join(' '));
    return terms.every((term) => searchText.includes(term));
  });
  for (const member of matching) roleCounts[memberRoleKey(member.role)] += 1;
  const visibleMembers = roleFilter === 'all' ? matching : matching.filter((member) => memberRoleKey(member.role) === roleFilter);

  const gate = useRef(createMutationGate());
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  async function removeMember(userIdToRemove: string, label: string) {
    if (gate.current.busy) return;
    if (!window.confirm(`Remover ${label} do grupo? (Pode gerar pedido de aprovação)`)) return;
    const reason = window.prompt('Motivo (opcional):');
    if (reason === null) return;
    const finish = gate.current.begin();
    if (!finish) return;
    setRemoving(userIdToRemove);
    setNotice(null);
    try {
      const res = await fetch(`/api/groups/${divvyId}/members/remove`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIdToRemove, reason }),
      });
      const receipt = await readMemberRemoval(res);
      if (receipt === 'requested') {
        setNotice({ kind: 'success', message: 'Pedido de remoção enviado para aprovação.' });
      } else if (receipt === 'removed' && await verifyMemberGone(
        await fetch(`/api/groups/${divvyId}`, { cache: 'no-store' }), divvyId, userIdToRemove,
      )) {
        setNotice({ kind: 'success', message: 'Membro removido.' });
      } else {
        setNotice({ kind: 'error', message: 'Não foi possível confirmar a remoção. Confira a lista e as solicitações antes de tentar novamente.' });
      }
    } catch {
      setNotice({ kind: 'error', message: 'Não foi possível confirmar a remoção. Confira a lista e as solicitações antes de tentar novamente.' });
    } finally {
      reload();
      finish();
      setRemoving(null);
    }
  }

  return (
    <div className="border rounded p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Membros</h2>
        <button className="border rounded px-3 py-1" type="button" onClick={reload} disabled={state.kind === 'loading' || removing !== null}>
          Recarregar
        </button>
      </div>

      {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.message}</p>}
      {state.kind === 'loading' ? (
        <p role="status">Carregando membros…</p>
      ) : state.kind !== 'ready' ? (
        <p role="alert">Não foi possível carregar os membros. Clique em Recarregar.</p>
      ) : (
        <div className="space-y-3">
          {members.length > 0 && (
            <div className="space-y-1">
              <label className="block text-sm font-medium" htmlFor={searchId}>Buscar membros</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={searchId}
                  type="search"
                  value={query}
                  onChange={(event) => setSearch({ divvyId, value: event.target.value })}
                  placeholder="E-mail ou função"
                  className="min-w-0 flex-1 rounded border bg-transparent px-3 py-1"
                  aria-describedby={`${searchId}-count`}
                />
                {query && <button type="button" className="rounded border px-3 py-1" onClick={() => setSearch({ divvyId, value: '' })}>Limpar busca</button>}
              </div>
              <div>
                <label className="block text-sm font-medium" htmlFor={`${searchId}-role`}>Filtrar por função</label>
                <select
                  id={`${searchId}-role`}
                  value={roleFilter}
                  onChange={(event) => setRoleSelection({ divvyId, value: event.target.value as RoleFilter })}
                  className="w-full rounded border bg-transparent px-3 py-1 sm:w-auto"
                >
                  <option value="all">Todas as funções ({matching.length})</option>
                  {(Object.keys(memberRoles) as MemberRole[]).map((role) => (
                    <option key={role} value={role}>{memberRoles[role]} ({roleCounts[role]})</option>
                  ))}
                </select>
              </div>
            </div>
          )}
          <p id={`${searchId}-count`} role="status" className="text-sm opacity-70">
            {terms.length || roleFilter !== 'all'
              ? `${visibleMembers.length} de ${members.length} ${members.length === 1 ? 'membro' : 'membros'}`
              : `${members.length} ${members.length === 1 ? 'membro' : 'membros'}`}
          </p>
          {visibleMembers.map((m) => (
            <div key={m.id} className="border rounded p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate">{m.email || 'Membro sem e-mail cadastrado'}</div>
                <div className="text-xs opacity-70">
                  Função: <b>{memberRoleLabel(m.role)}</b>
                </div>
              </div>

              <button className="border rounded px-3 py-1" type="button" disabled={removing !== null}
                aria-label={`Remover ${m.email || 'membro sem e-mail'}`}
                onClick={() => removeMember(m.userid, m.email || 'este membro')}>
                {removing === m.userid ? 'Processando…' : 'Remover'}
              </button>
            </div>
          ))}
          {members.length === 0
            ? <p className="opacity-70">Nenhum membro no grupo.</p>
            : visibleMembers.length === 0 && <p className="opacity-70">Nenhum membro corresponde aos filtros.</p>}
        </div>
      )}
    </div>
  );
}