'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  attachmentAccess, attachmentSize, expenseAttachmentRows, type ExpenseAttachmentRow,
} from '@/lib/expenseAttachmentView';
import { useCollectionRead } from './useCollectionRead';

type Props = { divvyId: string; expenseId: string };

export function ExpenseAttachments(props: Props) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="mt-3 border-t pt-2">
      <button type="button" aria-expanded={expanded} aria-controls={id} className="text-sm underline"
        onClick={() => setExpanded(open => !open)}>
        {expanded ? 'Ocultar comprovantes' : 'Ver comprovantes'}
      </button>
      <div id={id} hidden={!expanded} className="mt-2 space-y-2 text-sm">
        {expanded && <AttachmentList key={JSON.stringify([props.divvyId, props.expenseId])} {...props} />}
      </div>
    </div>
  );
}

function AttachmentList({ divvyId, expenseId }: Props) {
  const endpoint = '/api/groups/' + encodeURIComponent(divvyId) + '/expenses/' + encodeURIComponent(expenseId) + '/attachments';
  const { state, reload } = useCollectionRead<unknown>(endpoint, 'attachments');
  const rows = state.kind === 'ready' ? expenseAttachmentRows(state.rows, divvyId, expenseId) : null;

  return (
    <>
      {state.kind === 'loading' ? <p role="status">Carregando comprovantes…</p> :
        !rows ? <p role="alert">Não foi possível consultar os comprovantes desta despesa.</p> :
        rows.length === 0 ? <p>Nenhum comprovante nesta despesa.</p> :
        <ul aria-label="Comprovantes desta despesa" className="space-y-2">
          {rows.map(row => <AttachmentItem key={row.id} endpoint={endpoint} row={row} />)}
        </ul>}
      {state.kind !== 'loading' && <button type="button" className="rounded border px-3 py-1" onClick={reload}>
        {rows ? 'Recarregar comprovantes' : 'Tentar novamente'}
      </button>}
    </>
  );
}

function AttachmentItem({ endpoint, row }: { endpoint: string; row: ExpenseAttachmentRow }) {
  const active = useRef<AbortController | null>(null);
  const [link, setLink] = useState<ReturnType<typeof attachmentAccess>>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'expired'>('idle');
  const size = attachmentSize(row.sizebytes);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => {
      setLink(null);
      setStatus('expired');
    }, Math.max(0, link.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [link]);

  async function prepare() {
    if (active.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setStatus('loading');
    try {
      const now = Date.now();
      const response = await fetch(endpoint + '/' + encodeURIComponent(row.id) + '/download', { cache: 'no-store', signal });
      const body = response.ok ? await response.json() : null;
      const next = attachmentAccess(body, process.env.NEXT_PUBLIC_SUPABASE_URL, now);
      if (!signal.aborted) {
        if (next && next.expiresAt > Date.now()) {
          setLink(next);
          setStatus('idle');
        } else {
          setStatus('error');
        }
      }
    } catch {
      if (!signal.aborted) setStatus('error');
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return (
    <li className="space-y-1 rounded border p-2">
      <p className="break-words font-medium">{row.label}</p>
      {size && <p className="text-xs text-gray-600">{size}</p>}
      {status === 'loading' && <p role="status">Preparando link…</p>}
      {status === 'error' && <p role="alert">Não foi possível preparar o comprovante. Tente novamente.</p>}
      {status === 'expired' && <p role="status">O link expirou. Gere um novo para abrir o comprovante.</p>}
      {link
        ? <a href={link.href} target="_blank" rel="noopener noreferrer"
            onClick={event => {
              if (Date.now() >= link.expiresAt) {
                event.preventDefault();
                setLink(null);
                setStatus('expired');
              }
            }}
            className="inline-block underline">
            Abrir {row.label} em nova aba
          </a>
        : <button type="button" className="rounded border px-3 py-1 disabled:opacity-60" disabled={status === 'loading'} onClick={() => void prepare()}>
            Preparar link para {row.label}
          </button>}
    </li>
  );
}
