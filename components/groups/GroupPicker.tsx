'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

type Group = { id: string; name: string; isarchived?: boolean };
const destinations = {
  create: ['Nova despesa', 'expenses&new=1'],
  expenses: ['Despesas', 'expenses'],
  balances: ['Saldos', 'balances'],
} as const;

export default function GroupPicker({ action }: { action: keyof typeof destinations }) {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [title, tab] = destinations[action];
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    fetch('/api/groups', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.groups)) throw Error();
        if (!controller.signal.aborted) {
          setGroups(body.groups.filter((g: Group) => action !== 'create' || !g.isarchived));
        }
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [action, retry]);

  return (
    <main className="mx-auto max-w-xl space-y-5 px-5 py-10">
      <Link href="/dashboard" className="text-sm underline">Meus grupos</Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {action === 'expenses' && <Link className="inline-block rounded-lg bg-teal-700 px-4 py-2 text-white" href="/dashboard/expenses/create">Nova despesa</Link>}
      {error ? <div role="alert">Não foi possível carregar os grupos.{' '}
        <button className="underline" onClick={() => setRetry(n => n + 1)}>Tentar novamente</button>
      </div> : groups === null ? <p role="status">Carregando grupos…</p> : groups.length === 0 ?
        <Link className="underline" href="/dashboard/create-divvy">Crie um grupo para começar</Link> :
        <>
          <p>Escolha o grupo para continuar.</p>
          <ul className="space-y-3">
            {groups.map(g => <li key={g.id}>
              <Link href={`/groups/${encodeURIComponent(g.id)}?tab=${tab}`}
                className="flex items-center justify-between rounded-lg border p-4 hover:border-teal-600">
                {g.name}{g.isarchived ? ' (arquivado)' : ''}<span aria-hidden>→</span>
              </Link>
            </li>)}
          </ul>
        </>}
    </main>
  );
}
