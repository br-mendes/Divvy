'use client';

import { useId, useRef, useState } from 'react';
import InviteModal from '@/components/invite/InviteModal';
import { copyInviteLink } from '@/lib/inviteClipboard';

const instructions = 'Para entrar no grupo do Divvy, abra o link que te enviei e use a conta com o e-mail confirmado que indiquei. Se o convite tiver vencido, me avise para eu gerar outro.';

type InvitePanelProps = { divvyId: string; groupName: string };

export function InvitesPanel(props: InvitePanelProps) {
  // A draft or a generated link from another group must never survive a route change.
  return <GroupInvites key={props.divvyId} {...props} />;
}

function GroupInvites({ divvyId, groupName }: InvitePanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const template = useRef<HTMLTextAreaElement>(null);
  const guidance = useRef<HTMLDetailsElement>(null);
  const copyGate = useRef(false);
  const [copying, setCopying] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  async function copyInstructions() {
    if(copyGate.current) return;
    copyGate.current=true;
    setCopying(true);
    try {
      if (await copyInviteLink(instructions, navigator.clipboard)) {
        if(guidance.current?.open) setCopyStatus('Orientação copiada. Adicione o link do convite antes de enviar.');
      } else if(guidance.current?.open) {
        template.current?.focus();
        template.current?.select();
        setCopyStatus('Cópia automática não disponível. Copie o texto selecionado manualmente.');
      }
    } finally {
      copyGate.current=false;
      setCopying(false);
    }
  }

  function closeInvite() {
    setIsOpen(false);
    requestAnimationFrame(() => {
      if (opener.current?.isConnected) opener.current.focus();
    });
  }

  return (
    <section aria-labelledby={heading} className="space-y-3 rounded border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className="text-lg font-semibold">Convites</h2>
        <button ref={opener} type="button" className="rounded border px-3 py-1" onClick={() => setIsOpen(true)}>
          Convidar
        </button>
      </div>

      <p className="text-sm">
        Você está convidando para <strong className="break-words">{groupName}</strong>. O Divvy gera o link, mas não envia e-mail.
      </p>
      <details ref={guidance} onToggle={event=>{if(!event.currentTarget.open) setCopyStatus('');}} className="space-y-2 rounded border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Validade e compartilhamento do link</summary>
        <ul className="list-disc space-y-1 pl-5">
          <li>O convite vale por sete dias. Envie o link em particular à pessoa convidada.</li>
          <li>Para aceitar, ela precisa entrar com a conta de e-mail confirmado que você indicou.</li>
          <li>Gerar outro convite para o mesmo e-mail neste grupo substitui o link anterior.</li>
        </ul>
        <label className="block font-medium">
          Mensagem para acompanhar o link
          <textarea ref={template} readOnly rows={3} value={instructions}
            className="mt-1 block w-full resize-y rounded border bg-transparent px-2 py-1 font-normal" />
        </label>
        <button type="button" className="rounded border px-3 py-1" disabled={copying} onClick={() => void copyInstructions()}>{copying?'Copiando orientação…':'Copiar orientação'}</button>
        {copyStatus && <p role="status">{copyStatus}</p>}
      </details>

      {isOpen && <InviteModal divvyId={divvyId} divvyName={groupName} isOpen onClose={closeInvite} />}
    </section>
  );
}
