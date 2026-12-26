'use client';

import Link from 'next/link';
import { copyInviteLink } from '@/lib/inviteClipboard';
import { useEffect,useId,useReducer,useRef,useState,type FormEvent } from 'react';
import { createMutationGate } from '@/lib/mutationGate';
import { readMemberRemoval, readVerifiedMemberIds, verifyMemberGone } from '@/lib/memberRemoval';
import { readGroupOverview,type GroupOverview } from '@/lib/groupOverview';
import { isMemberSelf, joinedLabel, sortMemberRows, type MemberOrder } from '@/lib/memberPanelView';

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
type ContactFilter = 'all' | 'with-email' | 'without-email';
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

function MemberEmailCopy({email}:{email:string}) {
  const [state,setState]=useState<'idle'|'copying'|'copied'|'manual'>('idle');
  const pending=useRef(false);
  const manual=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(state==='manual') {
      manual.current?.focus();
      manual.current?.select();
    }
  },[state]);
  async function copy() {
    if(pending.current) return;
    pending.current=true;
    setState('copying');
    try {
      setState(await copyInviteLink(email,navigator.clipboard)?'copied':'manual');
    } finally {
      pending.current=false;
    }
  }
  return <div className="min-w-0 space-y-1">
    <button type="button" className="rounded border px-3 py-1" disabled={state==='copying'}
      onClick={()=>void copy()} aria-label={`Copiar e-mail: ${email}`}>Copiar e-mail</button>
    {state==='copied'&&<p role="status" className="text-sm">E-mail copiado.</p>}
    {state==='manual'&&<label className="block text-sm">
      Copie este e-mail manualmente
      <input ref={manual} type="text" readOnly value={email} className="block w-full min-w-0 rounded border px-2 py-1" />
    </label>}
  </div>;
}

export function MembersPanel({ divvyId }: { divvyId: string }) {
  return <MembersForGroup key={divvyId} divvyId={divvyId} />;
}

function MembersForGroup({divvyId}:{divvyId:string}) {
  const [revision,reload]=useReducer((n:number)=>n+1,0);
  const [read,setRead]=useState<{revision:number; data:GroupOverview<Member>}>();
  useEffect(()=>{
    const controller=new AbortController();
    void readGroupOverview<Member>(divvyId,controller.signal).then(data=>{
      if(data&&!controller.signal.aborted) setRead({revision,data});
    });
    return ()=>controller.abort();
  },[divvyId,revision]);
  const state=read?.revision===revision?read.data:{kind:'loading' as const};
  const viewerId=state.kind==='ready'?state.userId:undefined;
  const [order,setOrder]=useState<MemberOrder>('default');

  const [contact,setContact]=useState<ContactFilter>('all');
  const [onlySelf, setOnlySelf] = useState(false);
  const searchInput=useRef<HTMLInputElement>(null);
  const contactMatches=(email:string|null)=>contact==='all' ||
    (contact==='with-email' ? Boolean(email?.trim()) : !email?.trim());

  const searchId = useId();
  const [search, setSearch] = useState({ divvyId, value: '' });
  const [roleSelection, setRoleSelection] = useState<{ divvyId: string; value: RoleFilter }>({ divvyId, value: 'all' });
  const roleFilter = roleSelection.divvyId === divvyId ? roleSelection.value : 'all';
  const query = search.divvyId === divvyId ? search.value : '';
  const terms = normalizeMemberSearch(query).split(/\s+/).filter(Boolean);
  const members = state.kind === 'ready' ? state.members : [];
  const roleCounts: Record<MemberRole, number> = { owner: 0, admin: 0, member: 0, unknown: 0 };
  const matching = members.filter((member) => {
    const searchText = normalizeMemberSearch([member.email, memberRoleLabel(member.role), member.role].join(' '));
    return (!onlySelf || isMemberSelf(member.userid, viewerId)) && contactMatches(member.email) && terms.every((term) => searchText.includes(term));
  });
  for (const member of matching) roleCounts[memberRoleKey(member.role)] += 1;
  const visibleMembers = sortMemberRows(roleFilter === 'all' ? matching : matching.filter((member) => memberRoleKey(member.role) === roleFilter),order);

  const hasFilters=Boolean(query) || roleFilter !== 'all' || contact !== 'all' || order !== 'default' || onlySelf;
  function resetFilters() {
    setSearch({divvyId,value:''});
    setRoleSelection({divvyId,value:'all'});
    setContact('all');
    setOrder('default');
    setOnlySelf(false);
    searchInput.current?.focus();
  }

  const gate = useRef(createMutationGate());
  const [uncertain, setUncertain] = useState<ReadonlySet<string>>(() => new Set());
  const [confirmedAbsent, setConfirmedAbsent] = useState<ReadonlySet<string>>(() => new Set());
  const [checking, setChecking] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const modal=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  const returnedFromRequest=useRef(false);
  const [target,setTarget]=useState<{id:string;label:string}|null>(null);
  const [reason,setReason]=useState('');
  useEffect(()=>{
    if(target && !modal.current?.open) modal.current?.showModal();
  },[target]);
  async function recheckRemovals() {
    if (state.kind !== 'ready' || !uncertain.size) return;
    const finish = gate.current.begin();
    if (!finish) return;
    setChecking(true);
    try {
      const response = await fetch(`/api/groups/${encodeURIComponent(divvyId)}`, {cache:'no-store'});
      const ids = await readVerifiedMemberIds(response,divvyId);
      const absent = ids ? [...uncertain].filter(id => !ids.has(id.toLowerCase())) : [];
      if (absent.length) {
        setConfirmedAbsent(previous => new Set([...previous,...absent]));
        setUncertain(previous => new Set([...previous].filter(id => !absent.includes(id))));
      }
      setNotice(absent.length
        ? {kind:'success',message:`${absent.length} de ${uncertain.size} pessoas não constam mais na lista conferida. Nenhum pedido foi reenviado.`}
        : {kind:'error',message:'A lista ainda não confirmou a saída. Nenhum pedido foi reenviado.'});
    } catch {
      setNotice({kind:'error',message:'Não foi possível conferir a lista. Nenhum pedido foi reenviado.'});
    } finally {
      setChecking(false);
      finish();
      reload();
      heading.current?.focus();
    }
  }

  async function removeMember(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(gate.current.busy||!target||!viewerId||uncertain.has(target.id)||confirmedAbsent.has(target.id)||isMemberSelf(target.id,viewerId)) return;
    const userIdToRemove=target.id;
    const finish = gate.current.begin();
    if (!finish) return;
    setRemoving(userIdToRemove);
    setNotice(null);
    try {
      const res = await fetch(`/api/groups/${divvyId}/members/remove`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIdToRemove, reason:reason.trim() }),
      });
      const receipt = await readMemberRemoval(res, divvyId, viewerId, userIdToRemove);
      if (receipt === 'requested') {
        setNotice({ kind: 'success', message: 'Pedido de remoção enviado para aprovação.' });
      } else if (receipt === 'removed' && await verifyMemberGone(
        await fetch(`/api/groups/${divvyId}`, { cache: 'no-store' }), divvyId, userIdToRemove,
      )) {
        setNotice({ kind: 'success', message: 'Membro removido.' });
      } else {
        setUncertain(previous => new Set(previous).add(userIdToRemove));
        setNotice({ kind: 'error', message: 'Não foi possível confirmar a remoção. Confira a lista e as solicitações antes de tentar novamente.' });
      }
    } catch {
      setUncertain(previous => new Set(previous).add(userIdToRemove));
      setNotice({ kind: 'error', message: 'Não foi possível confirmar a remoção. Confira a lista e as solicitações antes de tentar novamente.' });
    } finally {
      setTarget(null);
      setReason('');
      returnedFromRequest.current=true;
      modal.current?.close();
      reload();
      finish();
      setRemoving(null);
    }
  }

  return (
    <div className="border rounded p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">Membros</h2>
        <button className="border rounded px-3 py-1" type="button" onClick={reload} disabled={state.kind === 'loading' || state.kind === 'signed-out' || state.kind === 'unavailable' || removing !== null || checking}>
          Recarregar
        </button>
      </div>

      {uncertain.size > 0 && state.kind === 'ready' && (
        <div className="space-y-2">
          <p className="text-sm">Há remoções sem confirmação. A conferência não faz novo pedido.</p>
          <Link className="block text-sm underline" href={'/groups/'+encodeURIComponent(divvyId)+'?tab=requests'}>
            Ver solicitações deste grupo
          </Link>
          <button type="button" className="rounded border px-3 py-1" disabled={checking || removing !== null}
            onClick={() => void recheckRemovals()}>{checking ? 'Conferindo…' : 'Conferir situação na lista'}</button>
        </div>
      )}
      {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.message}</p>}
      {state.kind === 'loading' ? (
        <p role="status">Carregando membros…</p>
      ) : state.kind === 'signed-out' ? (
        <div className="space-y-2">
          <p role="alert">Sua sessão terminou. Entre novamente para consultar os membros.</p>
          <Link className="underline" href={'/auth/login?'+new URLSearchParams({redirect:'/groups/'+encodeURIComponent(divvyId)+'?tab=members'})}>Voltar ao login</Link>
        </div>
      ) : state.kind === 'unavailable' ? (
        <p role="alert">A lista de membros não está disponível para esta conta.</p>
      ) : state.kind !== 'ready' ? (
        <p role="alert">Não foi possível carregar os membros. Clique em Recarregar.</p>
      ) : (
        <div className="space-y-3">
          {members.length > 0 && (
            <div className="space-y-1">
              <label className="block text-sm font-medium" htmlFor={searchId}>Buscar membros</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={searchInput}
                  id={searchId}
                  type="search"
                  value={query}
                  onChange={(event) => setSearch({ divvyId, value: event.target.value })}
                  placeholder="E-mail ou função"
                  className="min-w-0 flex-1 rounded border bg-transparent px-3 py-1"
                  aria-describedby={`${searchId}-count`}
                />
                {query && <button type="button" className="rounded border px-3 py-1" onClick={() => {setSearch({ divvyId, value: '' });searchInput.current?.focus();}}>Limpar busca</button>}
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
              <label className="block text-sm font-medium">E-mail na lista
                <select value={contact} onChange={event=>setContact(event.currentTarget.value as ContactFilter)}
                  className="mt-1 block w-full rounded border bg-transparent px-3 py-1 sm:w-auto">
                  <option value="all">Todos os membros</option>
                  <option value="with-email">Com e-mail</option>
                  <option value="without-email">Sem e-mail</option>
                </select>
              </label>
              <label className="block text-sm font-medium">Ordenar membros
                <select value={order} onChange={event=>setOrder(event.currentTarget.value as MemberOrder)}
                  className="mt-1 block w-full rounded border bg-transparent px-3 py-1 sm:w-auto">
                  <option value="default">Ordem da lista</option>
                  <option value="email">E-mail (A–Z)</option>
                  <option value="recent">Entradas mais recentes</option>
                </select>
              </label>
              {viewerId && <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={onlySelf} onChange={event => setOnlySelf(event.currentTarget.checked)} />
                Mostrar só meu cadastro
              </label>}
              {hasFilters && <button type="button" className="rounded border px-3 py-1" onClick={resetFilters}>Restaurar lista</button>}
            </div>
          )}
          <p id={`${searchId}-count`} role="status" className="text-sm opacity-70">
            {terms.length || roleFilter !== 'all' || contact !== 'all' || onlySelf
              ? `${visibleMembers.length} de ${members.length} ${members.length === 1 ? 'membro' : 'membros'}`
              : `${members.length} ${members.length === 1 ? 'membro' : 'membros'}`}
          </p>
          {visibleMembers.map((m) => {
            const self=isMemberSelf(m.userid,viewerId);
            const joined=joinedLabel(m.joinedat);
            return (
            <div key={m.id} className="border rounded p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="break-all font-medium">{m.email?.trim() || 'Sem e-mail na lista'}
                  {self && <span className="ml-2 rounded bg-gray-100 px-2 py-1 text-xs text-gray-800">Você</span>}
                </div>
                <div className="text-xs opacity-70">
                  Função: <b>{memberRoleLabel(m.role)}</b>
                  {joined && <span> · No grupo desde {joined}</span>}
                </div>
              </div>

              {m.email?.trim() && <MemberEmailCopy key={m.email.trim()} email={m.email.trim()} />}
              {viewerId && !self && <button className="border rounded px-3 py-1" type="button" disabled={removing !== null || checking || uncertain.has(m.userid) || confirmedAbsent.has(m.userid)}
                aria-label={`Remover ${m.email || 'membro sem e-mail'}`}
                onClick={event=>{
                  opener.current=event.currentTarget;
                  returnedFromRequest.current=false;
                  if (target?.id!==m.userid) setReason('');
                  setTarget({id:m.userid,label:m.email||'Membro sem e-mail cadastrado'});
                }}>
                {removing === m.userid ? 'Processando…' : 'Remover'}
              </button>}
            </div>
            );
          })}
          {members.length === 0
            ? <p className="opacity-70">Nenhum membro no grupo.</p>
            : visibleMembers.length === 0 && <p className="opacity-70">Nenhum membro corresponde aos filtros.</p>}
        </div>
      )}
      <dialog ref={modal} className="m-auto w-[min(92%,28rem)] rounded-lg border bg-white p-5 text-gray-900 backdrop:bg-black/50"
        aria-labelledby={searchId+'-remove-title'} aria-describedby={searchId+'-remove-help'}
        onCancel={event=>{if(gate.current.busy)event.preventDefault();}}
        onClose={()=>{
          if(returnedFromRequest.current) heading.current?.focus();
          else {
            setTarget(null);
            setReason('');
            opener.current?.focus();
          }
        }}>
        <form className="space-y-3" onSubmit={event=>void removeMember(event)}>
          <h3 id={searchId+'-remove-title'} className="font-semibold">Revisar remoção</h3>
          <p id={searchId+'-remove-help'} className="break-words text-sm">Participante: <strong>{target?.label}</strong>. A remoção pode precisar de aprovação.</p>
          <label className="block text-sm font-medium">Motivo (opcional)
            <textarea className="mt-1 block w-full rounded border p-2" rows={3} value={reason}
              disabled={removing!==null} onChange={event=>setReason(event.currentTarget.value)} />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus disabled={removing!==null} className="rounded border px-3 py-2" onClick={()=>modal.current?.close()}>Voltar sem remover</button>
            <button type="submit" disabled={!target || removing!==null} className="rounded bg-red-700 px-3 py-2 font-medium text-white disabled:opacity-60">
              {removing!==null ? 'Processando…' : 'Confirmar remoção'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}