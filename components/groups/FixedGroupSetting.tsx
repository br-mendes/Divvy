'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { confirmsFixedGroupSave, readFixedGroupState } from '@/lib/fixedGroupSettingResponse';
import { fixedGroupType } from '@/lib/recurrenceProjection';

type Props={divvyId:string;initialFixed:boolean;groupType:unknown;onSaved?:(fixed:boolean)=>void};
type Notice='saved'|'different'|'unconfirmed'|'session'|'denied';

export function FixedGroupSetting(props:Props) {
  return <FixedSettingForGroup key={props.divvyId} {...props} />;
}

function FixedSettingForGroup({divvyId,initialFixed,groupType,onSaved}:Props) {
  const helpId=useId();
  const checkbox=useRef<HTMLInputElement>(null);
  const [saved,setSaved]=useState(initialFixed);
  const [draft,setDraft]=useState(initialFixed);
  const [busy,setBusy]=useState<'saving'|'checking'|null>(null);
  const [notice,setNotice]=useState<Notice>();
  const gate=useRef(false);
  const automatic=fixedGroupType(groupType);
  const unknown=notice==='unconfirmed'||notice==='session'||notice==='denied';
  const groupPath='/groups/'+encodeURIComponent(divvyId);

  function accept(value:boolean) {
    setSaved(value);
    onSaved?.(value);
  }

  async function verify(requested:boolean) {
    setBusy('checking');
    let result:ReturnType<typeof readFixedGroupState>={kind:'unconfirmed'};
    try {
      const r=await fetch('/api'+groupPath,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      result=readFixedGroupState(r.status,r.ok?await r.json().catch(()=>null):null,divvyId);
    } catch { /* A failed read cannot confirm the preceding write. */ }
    if (result.kind==='ready') {
      accept(result.fixed);
      setNotice(result.fixed===requested?'saved':'different');
    } else setNotice(result.kind);
  }

  async function recheck() {
    if(gate.current||notice!=='unconfirmed') return;
    gate.current=true;
    try { await verify(draft); }
    finally { gate.current=false;setBusy(null); }
  }

  async function save() {
    if (gate.current||unknown||draft===saved) return;
    gate.current=true;
    setBusy('saving');
    setNotice(undefined);
    try {
      let confirmed=false;
      try {
        const response=await fetch('/api'+groupPath+'/fixed',{
          method:'PATCH',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json'},
          body:JSON.stringify({is_fixed:draft}),
        });
        confirmed=response.ok&&confirmsFixedGroupSave(await response.json().catch(()=>null),divvyId,draft);
      } catch { /* The response may have been lost after the change. */ }
      if (confirmed) {
        accept(draft);
        setNotice('saved');
      } else await verify(draft);
    } finally {
      gate.current=false;setBusy(null);
    }
  }

  return <form className="mt-3 space-y-2 rounded border p-3 text-sm" aria-busy={Boolean(busy)}
    onSubmit={event=>{event.preventDefault();void save();}}>
    <label className="flex items-center gap-2 font-medium">
      <input ref={checkbox} type="checkbox" checked={draft} disabled={Boolean(busy)||unknown} aria-describedby={helpId}
        onChange={event=>{setDraft(event.currentTarget.checked);setNotice(undefined);}} />
      Grupo fixo
    </label>
    <p id={helpId}>{automatic
      ? 'O tipo deste grupo já permite despesas recorrentes enquanto ele estiver aberto, mesmo sem esta marcação.'
      : 'A marcação permite usar despesas recorrentes enquanto o grupo estiver aberto.'}</p>
    {!unknown&&draft!==saved&&!busy&&<p role="status">Alteração ainda não aplicada.</p>}
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={Boolean(busy)||unknown||draft===saved} className="rounded border px-3 py-1 disabled:opacity-50">
        {busy==='saving'?'Salvando…':'Salvar configuração'}
      </button>
      {!unknown&&!busy&&draft!==saved&&<button type="button" className="rounded border px-3 py-1" onClick={()=>{
        setDraft(saved);setNotice(undefined);checkbox.current?.focus();
      }}>Descartar alteração</button>}
      {notice==='unconfirmed'&&<button type="button" disabled={Boolean(busy)} className="rounded border px-3 py-1"
        onClick={()=>void recheck()}>Conferir configuração atual</button>}
    </div>
    {busy==='checking'&&<p role="status">Conferindo a configuração salva…</p>}
    {!busy&&notice==='saved'&&<p role="status">Configuração do grupo salva.</p>}
    {!busy&&notice==='different'&&<p role="status">O grupo ainda está registrado como {saved?'fixo':'não fixo'}. Sua escolha não foi descartada.</p>}
    {!busy&&notice==='unconfirmed'&&<p role="alert">Não foi possível confirmar a configuração. Confira o valor salvo antes de reenviar.</p>}
    {!busy&&notice==='session'&&<div>
      <p role="alert">Sua sessão terminou antes de confirmar a configuração.</p>
      <Link className="underline" href={'/auth/login?redirect='+encodeURIComponent(groupPath)}>Entrar novamente para conferir</Link>
    </div>}
    {!busy&&notice==='denied'&&<p role="alert">A configuração já não está disponível para edição neste grupo.</p>}
  </form>;
}
