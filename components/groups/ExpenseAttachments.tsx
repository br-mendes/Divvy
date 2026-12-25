'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  attachmentAccess, attachmentLinkExpiry, attachmentSize, expenseAttachmentRows, filterAttachments, sortAttachmentRows, type AttachmentKind, type AttachmentOrder, type ExpenseAttachmentRow,
} from '@/lib/expenseAttachmentView';
import { supabase } from '@/lib/supabase';
import { createMutationGate } from '@/lib/mutationGate';
import { attachmentAccept, attachmentFileError, attachmentUploadReceipt, attachmentStorageReceipt, attachmentRemovalReceipt, attachmentDenial, reconcileAttachmentWrite, type UncertainAttachmentWrite } from '@/lib/expenseAttachmentMutation';
import { readCollection } from '@/lib/collectionRead';
import { useCollectionRead } from './useCollectionRead';

type Props = { divvyId: string; expenseId: string; canManage?: boolean };

export function ExpenseAttachments(props: Props) {
  return <ScopedExpenseAttachments key={JSON.stringify([props.divvyId, props.expenseId])} {...props} />;
}

function ScopedExpenseAttachments(props: Props) {
  const id = useId();
  const closeTitle = useId();
  const [hasFile,setHasFile] = useState(false);
  const [askClose,setAskClose] = useState(false);
  const keepOpen = useRef<HTMLButtonElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewPending,setReviewPending]=useState(false);
  useEffect(()=>{if(askClose) keepOpen.current?.focus();},[askClose]);
  function close() {
    setExpanded(false);
    setHasFile(false);
    setAskClose(false);
    toggle.current?.focus();
  }
  return (
    <div className="mt-3 border-t pt-2">
      <button ref={toggle} type="button" aria-expanded={expanded} aria-controls={id} className="text-sm underline" disabled={busy || reviewPending}
        onClick={() => { if (!expanded) setExpanded(true); else if (hasFile) setAskClose(true); else close(); }}>
        {expanded ? 'Ocultar comprovantes' : 'Ver comprovantes'}
      </button>
      <div id={id} hidden={!expanded} className="mt-2 space-y-2 text-sm">
        {askClose && hasFile && <section aria-labelledby={closeTitle} className="space-y-1 rounded border p-2">
          <p id={closeTitle}>O arquivo selecionado ainda não foi enviado. Ocultar descartará a seleção.</p>
          <div className="flex flex-wrap gap-2">
            <button ref={keepOpen} type="button" className="underline"
              onClick={()=>{setAskClose(false);toggle.current?.focus();}}>Continuar com a seleção</button>
            <button type="button" className="underline" disabled={busy || reviewPending} onClick={close}>Descartar e ocultar</button>
          </div>
        </section>}
        {expanded && <AttachmentList {...props} busy={busy} setBusy={setBusy} onReviewPending={setReviewPending} onFileSelected={(selected)=>{setHasFile(selected);if(!selected)setAskClose(false);}} />}
      </div>
    </div>
  );
}

function AttachmentList({ divvyId, expenseId, canManage=false, busy, setBusy, onReviewPending, onFileSelected }: Props & {busy:boolean;setBusy:(busy:boolean)=>void;onReviewPending:(pending:boolean)=>void;onFileSelected:(selected:boolean)=>void}) {
  const endpoint = '/api/groups/' + encodeURIComponent(divvyId) + '/expenses/' + encodeURIComponent(expenseId) + '/attachments';
  const scope={divvyId:divvyId.toLowerCase(),expenseId:expenseId.toLowerCase(),reportSignedOut:true};
  const [blocked,setBlocked]=useState<401|403|null>(null);
  const denied=useRef<401|403|null>(null);
  const active=useRef(true);
  const manage=useRef(canManage);
  manage.current=canManage;
  const { state, reload } = useCollectionRead<unknown>(blocked?null:endpoint, 'attachments',undefined,scope);
  const rows = !blocked && state.kind === 'ready' ? expenseAttachmentRows(state.rows,scope.divvyId,scope.expenseId) : null;

  const gate = useRef(createMutationGate());
  const inputId = useId();
  const [query,setQuery] = useState('');
  const [attachmentType,setAttachmentType] = useState<'all' | AttachmentKind>('all');
  const [order,setOrder] = useState<AttachmentOrder>('original');
  const searchInput=useRef<HTMLInputElement>(null);
  const [source,setSource] = useState<'all'|'legacy'|'current'>('all');
  const hasFilters = Boolean(query.trim()) || attachmentType!=='all' || source!=='all';
  const visible = rows ? sortAttachmentRows(filterAttachments(rows,query,attachmentType,source),order) : [];
  const [file,setFile] = useState<File|null>(null);
  function selectFile(next:File|null) {
    setFile(next);
    onFileSelected(next!==null);
  }
  const [removeId,setRemoveId] = useState('');
  const [feedback,setFeedback] = useState<{error:boolean;message:string}|null>(null);
  const [uncertain,setUncertain]=useState<UncertainAttachmentWrite|null>(null);
  const verifyFirst=uncertain!==null;
  const removeTrigger=useRef<HTMLButtonElement|null>(null);
  const cancelButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if (removeId&&!uncertain) cancelButton.current?.focus();},[removeId,uncertain]);

  function review(next:typeof uncertain) {
    setUncertain(next);
    onReviewPending(next!==null);
  }

  // Do not resume writes or display a previously issued link after losing
  // authorization. A new page load must establish a fresh session/list.
  function blockAccess(status:401|403) {
    if(denied.current===401 || denied.current===status) return;
    denied.current=status;
    setBlocked(status);
    selectFile(null);setRemoveId('');review(null);setFeedback(null);
    setQuery('');setAttachmentType('all');setSource('all');setOrder('original');
  }
  useEffect(()=>{
    active.current=true;
    let identity:string|null=null;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event:string,session:{user?:{id?:string}}|null)=>{
      const next=session?.user?.id??null;
      if(event==='SIGNED_OUT' || !next || (identity!==null&&identity!==next)) blockAccess(401);
      identity=next;
    });
    return ()=>{active.current=false;subscription.unsubscribe();};
  },[]);
  useEffect(()=>{
    if(state.kind==='signed-out') blockAccess(401);
    if(state.kind==='forbidden') blockAccess(403);
  },[state.kind]);
  useEffect(()=>{
    if(!canManage){selectFile(null);setRemoveId('');}
  },[canManage]);

  function cancelRemoval() {
    if(busy||gate.current.busy) return;
    setRemoveId('');
    const triggerId=removeTrigger.current?.id;
    if(triggerId) requestAnimationFrame(()=>document.getElementById(triggerId)?.focus());
  }

  function reconcile() {
    if(!rows || !uncertain || busy || state.kind!=='ready') return;
    const confirmed=reconcileAttachmentWrite(uncertain,state.rows);
    const message=uncertain.kind==='upload'
      ? confirmed?'O comprovante enviado aparece na lista. Não é preciso reenviar.'
        :'O vínculo não aparece na lista atualizada. Escolha o arquivo novamente se quiser tentar de novo.'
      : confirmed?'O registro não aparece mais na lista atualizada.'
        :'O registro ainda aparece. Antes de tentar remover novamente, confira se o link abre.';
    setFeedback({error:!confirmed,message});
    review(null);
    selectFile(null);
    setRemoveId('');
  }
  const canUpload = canManage;
  const fileError = file ? attachmentFileError(file) : null;

  async function mutate(kind:'upload'|'remove') {
    if (denied.current || !active.current || !canManage || !rows || verifyFirst || (kind==='upload' && (!canUpload || !file || fileError)) ||
        (kind==='remove' && !rows.some(row=>row.id===removeId&&!row.legacy))) return;
    const finish=gate.current.begin();
    if (!finish) return;
    setBusy(true);
    setFeedback(null);
    let exactPath='';
    try {
      if (kind==='upload' && file) {
        const basename=file.name.replace(/[^a-zA-Z0-9_.-]/g,'_').slice(-110);
        const path=scope.divvyId+'/'+scope.expenseId+'/'+crypto.randomUUID()+'-'+basename;
        exactPath=path;
        const bucket='expense-attachments';
        const result=await supabase.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false});
        if(!active.current || denied.current) return;
        const status=attachmentDenial(result.error);
        if(status){blockAccess(status);return;}
        if (!attachmentStorageReceipt(result,bucket,path) || !manage.current) {
          review({kind:'upload',target:path});
          selectFile(null);
          setFeedback({error:true,message:'O armazenamento não confirmou o envio ou a permissão mudou. Confira a lista antes de escolher o arquivo novamente.'});
          return;
        }
        const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({bucket,path,filename:file.name,mimetype:file.type,sizebytes:file.size})});
        if(!active.current || denied.current) return;
        if(response.status===401 || response.status===403){blockAccess(response.status);return;}
        const receipt=await response.json().catch(()=>null);
        if(!active.current || denied.current) return;
        if (!attachmentUploadReceipt(response.status,receipt,path,scope)) {
          review({kind:'upload',target:path});
          selectFile(null);
          setFeedback({error:true,message:'O vínculo com a despesa não foi confirmado. Confira os comprovantes antes de reenviar.'});
          return;
        }
        selectFile(null);
        setFeedback({error:false,message:'Comprovante vinculado à despesa.'});
      } else if (kind==='remove') {
        const response=await fetch(endpoint+'/'+encodeURIComponent(removeId),{method:'DELETE'});
        if(!active.current || denied.current) return;
        if(response.status===401 || response.status===403){blockAccess(response.status);return;}
        const receipt=await response.json().catch(()=>null);
        if(!active.current || denied.current) return;
        const refreshed=await readCollection<unknown>(endpoint,'attachments',new AbortController().signal,undefined,scope);
        if(!active.current || denied.current) return;
        if(refreshed?.kind==='signed-out'||refreshed?.kind==='forbidden'){blockAccess(refreshed.kind==='signed-out'?401:403);return;}
        const latest=refreshed?.kind==='ready'?expenseAttachmentRows(refreshed.rows,scope.divvyId,scope.expenseId):null;
        if (!attachmentRemovalReceipt(response.status,receipt,scope,removeId) || !latest || latest.some(row=>row.id===removeId)) {
          review({kind:'remove',target:removeId});
          setFeedback({error:true,message:'A remoção não foi confirmada. Confira a lista antes de tentar novamente.'});
          return;
        }
        setRemoveId('');
        setFeedback({error:false,message:'Comprovante removido.'});
      }
    } catch (error) {
      if(!active.current || denied.current) return;
      const status=attachmentDenial(error);
      if(status){blockAccess(status);return;}
      if(kind==='upload') selectFile(null);
      if (kind==='remove' || exactPath) review({kind,target:kind==='remove'?removeId:exactPath});
      setFeedback({error:true,message:'A operação não foi confirmada. Confira a lista antes de tentar novamente.'});
    } finally {
      finish();
      if(active.current){
        setBusy(false);
        if(!denied.current) reload();
      }
    }
  }

  if(blocked || state.kind==='signed-out' || state.kind==='forbidden')
    return <p role="alert">{blocked===401 || state.kind==='signed-out'
      ?'Sua sessão não foi confirmada. Entre novamente para consultar os comprovantes.'
      :'O acesso aos comprovantes não foi confirmado. Atualize a página antes de continuar.'}</p>;

  return (
    <>
      {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
      {!canManage && <p className="text-sm text-gray-600">Consulta somente. Adicionar ou remover comprovantes não está disponível nesta despesa.</p>}
      {canUpload && rows && <div className="space-y-1">
        <label htmlFor={inputId} className="block font-medium">Adicionar comprovante</label>
        <input id={inputId} type="file" accept={attachmentAccept} disabled={busy || verifyFirst}
          onChange={e=>{selectFile(e.currentTarget.files?.[0]??null);e.currentTarget.value='';}} />
        <p>PDF ou imagem, até 10 MiB.</p>
        {file && <div className="flex flex-wrap gap-2">
          <p className="break-all">{file.name} {attachmentSize(file.size) && '· '+attachmentSize(file.size)}</p>
          <button type="button" className="underline" disabled={busy||verifyFirst} onClick={()=>selectFile(null)}>Limpar seleção</button>
        </div>}
        {fileError && <p role="alert">{fileError}</p>}
        <button type="button" className="rounded border px-3 py-1 disabled:opacity-60"
          disabled={busy || !file || !!fileError || verifyFirst} onClick={()=>void mutate('upload')}>Enviar comprovante</button>
      </div>}
      {busy && <p role="status">Confirmando alteração…</p>}
      {verifyFirst && <p role="status">Aguarde a consulta e confira o resultado antes de continuar. Enquanto isso, mantenha os comprovantes abertos.</p>}
      {rows && verifyFirst && <button type="button" className="underline" disabled={busy} onClick={reconcile}>
        Conferir resultado na lista atualizada
      </button>}
      {rows && (rows.length>1 || hasFilters) && <div className="flex flex-wrap gap-2">
        <label className="min-w-0 basis-full sm:flex-1">Buscar comprovante
          <input ref={searchInput} type="search" value={query} disabled={busy || (!!removeId && !verifyFirst)}
            onChange={event=>setQuery(event.currentTarget.value)} className="block w-full rounded border px-2 py-1" />
        </label>
        <label>Tipo de arquivo
          <select value={attachmentType} disabled={busy || (!!removeId && !verifyFirst)}
            onChange={event=>setAttachmentType(event.currentTarget.value as 'all' | AttachmentKind)}
            className="block w-full rounded border px-2 py-1">
            <option value="all">Todos</option><option value="pdf">PDF</option>
            <option value="image">Imagens</option><option value="other">Outros / não informado</option>
          </select>
        </label>
        <label>Origem
          <select value={source} disabled={busy || (!!removeId && !verifyFirst)}
            onChange={event=>setSource(event.currentTarget.value as typeof source)} className="block w-full rounded border px-2 py-1">
            <option value="all">Todas</option><option value="current">Atuais</option><option value="legacy">Legados</option>
          </select>
        </label>
        <label>Ordem dos comprovantes
          <select value={order} disabled={busy || (!!removeId && !verifyFirst)}
            onChange={event=>setOrder(event.currentTarget.value as AttachmentOrder)} className="block w-full rounded border px-2 py-1">
            <option value="original">Ordem da lista</option><option value="name">Nome (A–Z)</option>
            <option value="newest">Data do registro (mais recente)</option><option value="oldest">Data do registro (mais antiga)</option>
          </select>
        </label>
      </div>}
      {rows && hasFilters &&
        <div className="space-y-1"><p role="status">{visible.length} de {rows.length} comprovantes exibidos.</p>
          <button type="button" className="underline" disabled={busy || (!!removeId && !verifyFirst)}
            onClick={()=>{setQuery('');setAttachmentType('all');setSource('all');searchInput.current?.focus();}}>Limpar filtros</button></div>}
      {state.kind === 'loading' ? <p role="status">Carregando comprovantes…</p> :
        !rows ? <p role="alert">Não foi possível consultar os comprovantes desta despesa.</p> :
        rows.length === 0 ? <p>Nenhum comprovante nesta despesa.</p> :
        visible.length === 0 ? <p>Nenhum comprovante corresponde aos filtros.</p> :
        <ul aria-label="Comprovantes desta despesa" className="space-y-2">
          {visible.map(row => <AttachmentItem key={row.id} endpoint={endpoint} row={row} onDenied={blockAccess}>
            {canManage && !row.legacy && (removeId===row.id ? <div className="space-x-2" onKeyDown={event=>{
              if(event.key==='Escape'&&!event.defaultPrevented&&!busy&&!gate.current.busy){
                event.preventDefault();
                cancelRemoval();
              }
            }}>
              <p>Remover {row.label} desta despesa?</p>
              <button type="button" ref={cancelButton} className="underline" disabled={busy} onClick={cancelRemoval}>Cancelar</button>
              <button type="button" className="underline" disabled={busy || verifyFirst}
                onClick={()=>void mutate('remove')}>Confirmar remoção</button>
            </div> : <button type="button" className="ml-2 underline" disabled={busy || !!removeId || verifyFirst}
              id={inputId+'-remove-'+row.id}
              onClick={e=>{removeTrigger.current=e.currentTarget;setRemoveId(row.id);}}>Remover {row.label}</button>)}
          </AttachmentItem>)}
        </ul>}
      {state.kind !== 'loading' && <button type="button" className="rounded border px-3 py-1" onClick={reload} disabled={busy}>
        {rows ? 'Recarregar comprovantes' : 'Tentar novamente'}
      </button>}
    </>
  );
}

function AttachmentItem({ endpoint, row, children, onDenied }: { endpoint: string; row: ExpenseAttachmentRow; children?: React.ReactNode; onDenied:(status:401|403)=>void }) {
  const active = useRef<AbortController | null>(null);
  const [link, setLink] = useState<ReturnType<typeof attachmentAccess>>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'expired'>('idle');
  const size = attachmentSize(row.sizebytes);
  const openLink = useRef<HTMLAnchorElement>(null);
  const prepareButton = useRef<HTMLButtonElement>(null);
  const linkHint=useId();
  const focusNext = useRef<'link'|'button'|null>(null);
  useEffect(()=>{
    if (link && focusNext.current==='link') openLink.current?.focus();
    else if (!link && focusNext.current==='button') prepareButton.current?.focus();
    focusNext.current=null;
  },[link,status]);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => {
      if(document.activeElement===openLink.current) focusNext.current='button';
      setLink(null);
      setStatus('expired');
    }, Math.max(0, link.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [link]);

  async function prepare() {
    if (active.current) return;
    const controller = new AbortController();
    const moveFocus = document.activeElement === prepareButton.current;
    const { signal } = controller;
    active.current = controller;
    setStatus('loading');
    try {
      const now = Date.now();
      const response = await fetch(endpoint + '/' + encodeURIComponent(row.id) + '/download', { cache: 'no-store', signal });
      if(!signal.aborted && (response.status===401 || response.status===403)){setLink(null);onDenied(response.status);return;}
      const body = response.status===200 ? await response.json() : null;
      const next = attachmentAccess(body, process.env.NEXT_PUBLIC_SUPABASE_URL, now);
      if (!signal.aborted) {
        if (next && next.expiresAt > Date.now()) {
          if (moveFocus && (document.activeElement===document.body || document.activeElement===prepareButton.current)) focusNext.current='link';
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
      <p className="text-xs text-gray-600">
        {[row.kind==='pdf'?'PDF':row.kind==='image'?'Imagem':'Tipo não detalhado',size,row.createdAt?(row.createdAt+' (Brasília)'):null].filter(Boolean).join(' · ')}
      </p>
      {row.legacy && <p className="text-xs text-gray-600">Comprovante legado · somente leitura</p>}
      {status === 'loading' && <p role="status">Preparando link…</p>}
      {status === 'error' && <p role="alert">Não foi possível preparar o comprovante. Tente novamente.</p>}
      {status === 'expired' && <p role="status">O link expirou. Gere um novo para abrir o comprovante.</p>}
      {link
        ? <div className="space-y-1"><a ref={openLink} href={link.href} target="_blank" rel="noopener noreferrer" aria-describedby={linkHint}
            onClick={event => {
              if (Date.now() >= link.expiresAt) {
                event.preventDefault();
                focusNext.current='button';
                setLink(null);
                setStatus('expired');
              }
            }}
            className="inline-block underline">
            Abrir {row.label} em nova aba
          </a>
          <p id={linkHint} className="text-xs text-gray-600">Link temporário até <time dateTime={new Date(link.expiresAt).toISOString()}>{attachmentLinkExpiry(link.expiresAt)}</time> (Brasília). Ocultar não revoga o link.</p>
          <button type="button" className="underline" aria-label={'Ocultar link de '+row.label}
            onClick={()=>{focusNext.current='button';setLink(null);setStatus('idle');}}>Ocultar link neste painel</button>
        </div>
        : <button ref={prepareButton} type="button" className="rounded border px-3 py-1 disabled:opacity-60" disabled={status === 'loading'} onClick={() => void prepare()}>
            Preparar link para {row.label}
          </button>}
      {children}
    </li>
  );
}
