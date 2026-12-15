'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import { groupCreationDraft, groupCreationRejection, groupTypeLabel, type GroupType } from './groupCreationDraft';

type Submission = { kind: 'editing' | 'sending' | 'uncertain' | 'session' } | { kind: 'created'; id: string };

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
  const [description, setDescription] = React.useState('');
  const [reviewing, setReviewing] = React.useState(false);
  const [confirmExit, setConfirmExit] = React.useState(false);
  const exitHeading = React.useRef<HTMLHeadingElement>(null);
  const backLink = React.useRef<HTMLAnchorElement>(null);
  const nameInput = React.useRef<HTMLInputElement>(null);
  const reviewHeading = React.useRef<HTMLHeadingElement>(null);
  const nextAction = React.useRef<HTMLAnchorElement>(null);
  const [type, setType] = React.useState<GroupType>('trip');
  const [submission, setSubmission] = React.useState<Submission>({ kind: 'editing' });
  const submitted = React.useRef(false);
  const sending = submission.kind === 'sending';
  const locked = submission.kind !== 'editing';
  const [error, setError] = React.useState<string | null>(null);
  const draft = groupCreationDraft(name, description, type, fixed, recurringRules);
  const dirty = Boolean(name || description || fixed || type !== 'trip');

  React.useEffect(() => {
    if (confirmExit) exitHeading.current?.focus();
  }, [confirmExit]);

  function backToEditing() {
    setReviewing(false);
    requestAnimationFrame(() => nameInput.current?.focus());
  }

  React.useEffect(() => {
    if (reviewing) reviewHeading.current?.focus();
  }, [reviewing]);


  React.useEffect(() => {
    if (['session','uncertain','created'].includes(submission.kind)) nextAction.current?.focus();
  }, [submission.kind]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitted.current || confirmExit) return;
    if (!draft) {
      setError('Informe um nome para o grupo.');
      nameInput.current?.focus();
      return;
    }
    setError(null);
    if (!reviewing) {
      setReviewing(true);
      return;
    }
    submitted.current = true;
    setSubmission({ kind: 'sending' });
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
        signal: AbortSignal.timeout(15000),
      });
      const json = await res.json().catch(() => null);
      const rejection = groupCreationRejection(res.status, json);
      if (rejection === 'session') {
        setSubmission({ kind: 'session' });
        return;
      }
      if (rejection === 'validation') {
        setError('Confira o nome, o tipo e a configuração do grupo antes de tentar novamente.');
        setReviewing(false);
        requestAnimationFrame(() => nameInput.current?.focus());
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
        <h1 className="text-2xl font-bold">Criar grupo</h1>
        <Link ref={backLink} className="underline text-sm" href="/groups" onNavigate={event => {
          if (sending || (dirty && submission.kind !== 'created')) {
            event.preventDefault();
            if (!sending) setConfirmExit(true);
          }
        }}>Voltar</Link>
      </div>

      {confirmExit && <section className="space-y-2 rounded-md border p-3 text-sm" aria-labelledby="new-divvy-exit">
        <h2 id="new-divvy-exit" ref={exitHeading} tabIndex={-1} className="font-medium">Sair da criação do grupo?</h2>
        <p>{submission.kind === 'uncertain'
          ? 'A criação ainda não foi confirmada. Sair descarta apenas este rascunho local.'
          : 'Os dados preenchidos serão descartados ao sair.'}</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="underline" onClick={() => { setConfirmExit(false); backLink.current?.focus(); }}>Ficar na página</button>
          <Link className="underline" href="/groups">Sair e descartar rascunho</Link>
        </div>
      </section>}

      <form onSubmit={onSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4" aria-busy={sending}>
        <div className="space-y-1">
          <label htmlFor="new-divvy-name" className="text-sm font-medium text-gray-700">Nome</label>
          <input
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            id="new-divvy-name"
            ref={nameInput}
            value={name}
            readOnly={locked || reviewing}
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
            disabled={locked || reviewing}
            onChange={event => {
              const next = event.currentTarget.value as GroupType;
              if (next === 'home') setFixed(false);
              setType(next);
            }}
          >
            <option value="trip">Viagem</option>
            <option value="group">Grupo</option>
            <option value="home">Casa</option>
          </select>
          <p className="text-xs text-gray-500">Escolha o tipo que melhor descreve o grupo.</p>
        </div>

        <div className="space-y-1">
          <label htmlFor="new-divvy-description" className="text-sm font-medium text-gray-700">Descrição (opcional)</label>
          <textarea id="new-divvy-description" rows={3} value={description} readOnly={locked || reviewing}
            onChange={event => setDescription(event.currentTarget.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            placeholder="Ex.: Despesas da viagem de janeiro" />
        </div>

        {recurringRules && type === 'home' && (
          <p className="rounded-md bg-gray-50 p-2 text-sm text-gray-700">
            Grupos do tipo Casa permitem despesas recorrentes automaticamente enquanto estiverem abertos.
          </p>
        )}

        {recurringRules && type !== 'home' && (
          <div className="space-y-1">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={fixed} disabled={locked || reviewing} aria-describedby="new-divvy-fixed-help" onChange={event => setFixed(event.currentTarget.checked)} />
              Grupo fixo
            </label>
            <p id="new-divvy-fixed-help" className="text-xs text-gray-500">Permite usar despesas recorrentes neste grupo enquanto ele estiver aberto.</p>
          </div>
        )}

        {reviewing && draft && (
          <section className="space-y-2 rounded-md border bg-gray-50 p-3" aria-labelledby="new-divvy-review" onKeyDown={event => {
            if (!locked && event.key === 'Escape') { event.preventDefault(); backToEditing(); }
          }}>
            <h2 id="new-divvy-review" ref={reviewHeading} tabIndex={-1} className="font-medium">Confira o grupo antes de criar</h2>
            <dl className="space-y-1 text-sm">
              <div><dt className="inline font-medium">Nome: </dt><dd className="inline break-words">{draft.name}</dd></div>
              <div><dt className="inline font-medium">Tipo: </dt><dd className="inline">{groupTypeLabel[draft.type]}</dd></div>
              <div><dt className="inline font-medium">Descrição: </dt><dd className="inline whitespace-pre-wrap break-words">{draft.description ?? 'Sem descrição'}</dd></div>
              {recurringRules && <div><dt className="inline font-medium">Recorrências: </dt><dd className="inline">{draft.type === 'home' || draft.is_fixed ? 'Permitidas' : 'Não habilitadas'}</dd></div>}
            </dl>
            {!locked && <button type="button" className="text-sm underline" onClick={backToEditing}>Voltar para editar</button>}
          </section>
        )}

        {error ? (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        {submission.kind === 'session' && (
          <p role="alert" className="text-sm text-red-700">
            Sua sessão terminou. <Link ref={nextAction} className="underline" href="/auth/login?redirect=%2Fdashboard%2Fcreate-divvy"
              target="_blank" rel="noopener">Entre em uma nova aba</Link> para manter o rascunho aberto.
            Depois de entrar, volte aqui e <button type="button" className="underline" onClick={() => {
              submitted.current = false;
              setSubmission({ kind:'editing' });
              reviewHeading.current?.focus();
            }}>retome a revisão</button>.
          </p>
        )}
        {submission.kind === 'uncertain' && (
          <p role="alert" className="text-sm text-red-700">
            Não foi possível confirmar a criação. Confira se o grupo apareceu no{' '}
            <Link ref={nextAction} className="underline" href="/groups" target="_blank" rel="noopener">lista de grupos (nova aba)</Link>{' '}
            antes de enviar outro pedido. Os dados preenchidos continuam aqui.
          </p>
        )}
        {submission.kind === 'created' && (
          <p role="status" className="text-sm">
            Grupo criado. <Link ref={nextAction} className="underline" href={`/groups/${submission.id}`}>Abrir grupo</Link>
          </p>
        )}
        <button
          disabled={locked || confirmExit}
          className={[
            'inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium',
            'bg-black text-white hover:bg-gray-900',
            sending ? 'opacity-60 cursor-not-allowed' : '',
          ].join(' ')}
          type="submit"
        >
          {sending ? 'Criando…' : submission.kind === 'created' ? 'Grupo criado' : reviewing ? 'Confirmar criação' : 'Revisar grupo'}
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
