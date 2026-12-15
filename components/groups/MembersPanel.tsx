'use client';

import { useCollectionRead } from './useCollectionRead';

type Member = {
  id: string;
  userid: string;
  email: string | null;
  role: string;
  joinedat: string | null;
};

export function MembersPanel({ divvyId }: { divvyId: string }) {
  const { state, reload } = useCollectionRead<Member>(`/api/groups/${divvyId}`, 'members');

  async function removeMember(userIdToRemove: string, email: string) {
    const ok = window.confirm(`Remover ${email} do grupo? (Pode gerar pedido de aprovação)`);
    if (!ok) return;

    const reason = window.prompt('Motivo (opcional):') ?? '';
    const res = await fetch(`/api/groups/${divvyId}/members/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userIdToRemove, reason }),
    });
    const data = await res.json();

    if (!res.ok) {
      alert(data.error ?? 'Erro ao remover/solicitar remoção');
      return;
    }

    if (data.action === 'removed') {
      alert('Membro removido.');
      reload();
      return;
    }

    if (data.action === 'requested') {
      alert('Pedido de remoção enviado para aprovação.');
      return;
    }

    alert('Ação concluída.');
  }

  return (
    <div className="border rounded p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Membros</h2>
        <button className="border rounded px-3 py-1" type="button" onClick={reload} disabled={state.kind === 'loading'}>
          Recarregar
        </button>
      </div>

      {state.kind === 'loading' ? (
        <p role="status">Carregando membros…</p>
      ) : state.kind !== 'ready' ? (
        <p role="alert">Não foi possível carregar os membros. Clique em Recarregar.</p>
      ) : (
        <div className="space-y-2">
          {state.rows.map((m) => (
            <div key={m.id} className="border rounded p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate">{m.email || 'Membro sem e-mail cadastrado'}</div>
                <div className="text-xs opacity-70">
                  Função: <b>{m.role === 'owner' ? 'Responsável' : m.role === 'admin' ? 'Administrador' : m.role === 'member' ? 'Membro' : m.role}</b>
                </div>
              </div>

              <button className="border rounded px-3 py-1" type="button" onClick={() => removeMember(m.userid, m.email || 'este membro')}>
                Remover
              </button>
            </div>
          ))}
          {state.rows.length === 0 && <p className="opacity-70">Nenhum membro encontrado.</p>}
        </div>
      )}
    </div>
  );
}