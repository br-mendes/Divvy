'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';

type GroupType = 'trip' | 'group' | 'home';
type Submission = { kind: 'editing' | 'sending' | 'uncertain' } | { kind: 'created'; id: string };

function getCreatedGroupId(payload: unknown) {
  if (!payload || typeof payload !== 'object' || !('ok' in payload) || payload.ok !== true || !('group' in payload)) return null;
  const group = payload.group;
  if (!group || typeof group !== 'object' || !('id' in group) || typeof group.id !== 'string') return null;
  return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(group.id) ? group.id : null;
}

function CreateDivvyPageContent({ recurringRules }: { recurringRules: boolean }) {
  const router = useRouter();
  const [fixed, setFixed] = React.useState(false);
  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<GroupType>('trip');
  const [submission, setSubmission] = React.useState<Submission>({ kind: 'editing' });
  const submitted = React.useRef(false);
  const sending = submission.kind === 'sending';
  const locked = submission.kind !== 'editing';
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitted.current) return;
    const normalizedName = name.trim();
    if (!normalizedName) {
      setError('Informe um nome para o grupo.');
      return;
    }
    setError(null);
    submitted.current = true;
    setSubmission({ kind: 'sending' });
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: normalizedName, type, ...(recurringRules ? { is_fixed: fixed } : {}) }),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 401 && json?.code === 'UNAUTHENTICATED') {
        setError('Sua sessão expirou. Entre novamente antes de criar o grupo.');
        submitted.current = false;
        setSubmission({ kind: 'editing' });
        return;
      }

      const id = res.status === 201 ? getCreatedGroupId(json) : null;
      if (!id) {
        setSubmission({ kind: 'uncertain' });
        return;
      }

      setSubmission({ kind: 'created', id });
      router.push(`/groups/${id}`);
    } catch {
      setSubmission((current) => current.kind === 'created' ? current : { kind: 'uncertain' });
    }
  }

  return (
    <main className="max-w-xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Criar Divvy</h1>
        <Link className="underline text-sm" href="/dashboard">Voltar</Link>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4" aria-busy={sending}>
        <div className="space-y-1">
          <label htmlFor="new-divvy-name" className="text-sm font-medium text-gray-700">Nome</label>
          <input
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            id="new-divvy-name"
            value={name}
            readOnly={locked}
            onChange={(e) => { setName(e.target.value); setError(null); }}
            placeholder="Ex.: Viagem RJ"
            required
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="new-divvy-type" className="text-sm font-medium text-gray-700">Tipo</label>
          <select
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            id="new-divvy-type"
            value={type}
            disabled={locked}
            onChange={(e) => setType(e.target.value as GroupType)}
          >
            <option value="trip">Viagem</option>
            <option value="group">Grupo</option>
            <option value="home">Casa</option>
          </select>
          <p className="text-xs text-gray-500">Escolha o tipo que melhor descreve o grupo.</p>
        </div>

        {recurringRules && (
          <div className="space-y-1">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={fixed} disabled={locked} aria-describedby="new-divvy-fixed-help" onChange={event => setFixed(event.currentTarget.checked)} />
              Grupo fixo
            </label>
            <p id="new-divvy-fixed-help" className="text-xs text-gray-500">Permite usar despesas recorrentes neste grupo enquanto ele estiver aberto.</p>
          </div>
        )}

        {error ? (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        {submission.kind === 'uncertain' && (
          <p role="alert" className="text-sm text-red-700">
            Não foi possível confirmar a criação. Confira se o grupo apareceu no{' '}
            <Link className="underline" href="/dashboard" target="_blank" rel="noopener">painel (nova aba)</Link>{' '}
            antes de enviar outro pedido. O nome e o tipo continuam aqui.
          </p>
        )}
        {submission.kind === 'created' && (
          <p role="status" className="text-sm">
            Grupo criado. <Link className="underline" href={`/groups/${submission.id}`}>Abrir grupo</Link>
          </p>
        )}
        <button
          disabled={locked}
          className={[
            'inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium',
            'bg-black text-white hover:bg-gray-900',
            sending ? 'opacity-60 cursor-not-allowed' : '',
          ].join(' ')}
          type="submit"
        >
          {sending ? 'Criando…' : submission.kind === 'created' ? 'Grupo criado' : 'Criar'}
        </button>
      </form>

      <div className="text-xs text-gray-500">
        Você será o responsável pelo grupo e poderá convidar participantes.
      </div>
    </main>
  );
}

export default function CreateDivvyClient({ recurringRules }: { recurringRules: boolean }) {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <CreateDivvyPageContent recurringRules={recurringRules} />
    </Suspense>
  );
}
