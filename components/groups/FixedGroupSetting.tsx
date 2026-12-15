'use client';

import { useId, useRef, useState } from 'react';

export function FixedGroupSetting({ divvyId, initialFixed, groupType, onSaved }: {
  divvyId: string;
  initialFixed: boolean;
  groupType: unknown;
  onSaved?: (fixed: boolean) => void;
}) {
  const helpId = useId();
  const [saved, setSaved] = useState(initialFixed);
  const [draft, setDraft] = useState(initialFixed);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'ok' | 'uncertain'>();
  const pending = useRef(false);
  const automatic = groupType === 'home' || groupType === 'roommate' || groupType === 'couple';

  async function save() {
    if (pending.current || draft === saved) return;
    pending.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      const response = await fetch(`/api/groups/${encodeURIComponent(divvyId)}/fixed`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_fixed: draft }),
      });
      const body = await response.json();
      if (!response.ok || body?.ok !== true || body?.group?.id !== divvyId.toLowerCase() || body.group.is_fixed !== draft) throw new Error();
      setSaved(draft);
      setNotice('ok');
      onSaved?.(draft);
    } catch {
      setNotice('uncertain');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="mt-3 space-y-1 rounded border p-3 text-sm" aria-busy={busy} onSubmit={event => { event.preventDefault(); void save(); }}>
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" checked={draft} disabled={busy} aria-describedby={helpId}
          onChange={event => { setDraft(event.currentTarget.checked); setNotice(undefined); }} />
        Grupo fixo
      </label>
      <p id={helpId}>{automatic
        ? 'O tipo deste grupo já permite despesas recorrentes enquanto ele estiver aberto, mesmo sem esta marcação.'
        : 'A marcação permite usar despesas recorrentes enquanto o grupo estiver aberto.'}</p>
      <button type="submit" disabled={busy || draft === saved} className="rounded border px-3 py-1 disabled:opacity-50">
        {busy ? 'Salvando…' : 'Salvar configuração'}
      </button>
      {notice === 'ok' && <p role="status">Configuração do grupo salva.</p>}
      {notice === 'uncertain' && <p role="alert">Não foi possível confirmar a configuração. Você pode tentar salvar novamente.</p>}
    </form>
  );
}
