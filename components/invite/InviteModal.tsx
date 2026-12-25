
"use client";

import React, { useState, useEffect, useRef, useId } from 'react';
import { createMutationGate } from '@/lib/mutationGate';
import { inviteReceipt } from '@/lib/inviteReceipt';
import { copyInviteLink } from '@/lib/inviteClipboard';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import SuccessCheck from '../ui/SuccessCheck';
import toast from 'react-hot-toast';
import { Copy, Share2 } from 'lucide-react';
import { inviteShareMessage, normalizeInviteRecipient } from '@/lib/invitePresentation';

interface InviteModalProps {
  divvyId: string;
  divvyName: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function InviteModal({
  divvyId,
  divvyName,
  isOpen,
  onClose,
}: InviteModalProps) {
  const { user } = useAuth();
  const gate = useRef(createMutationGate());
  const emailId = useId();
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    if (!dialog.open) dialog.showModal();
    document.getElementById(emailId)?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, [isOpen, emailId]);
  const inviteInput = useRef<HTMLInputElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const [copyHint, setCopyHint] = useState('');
  const shareText = useRef<HTMLTextAreaElement>(null);
  const resultRevision = useRef(0);
  const [shareHint, setShareHint] = useState('');
  const [failure, setFailure] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [reviewEmail, setReviewEmail] = useState('');
  const [showQR, setShowQR] = useState(false);
  const [qrError, setQRError] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copiedToClipboard, setCopiedToClipboard] = useState(false);

  useEffect(() => {
    if (!inviteLink || !showQR || qrCodeUrl || qrError) return;
    let active = true;
    void import('qrcode').then(qr => qr.default.toDataURL(inviteLink)).then(url => {
      if (active) setQrCodeUrl(url);
    }).catch(() => { if (active) setQRError(true); });
    return () => { active = false; };
  }, [inviteLink, showQR, qrCodeUrl, qrError]);

  useEffect(() => {
    if (inviteLink) inviteInput.current?.focus();
    else if (reviewEmail) reviewHeading.current?.focus();
  }, [inviteLink, reviewEmail]);

  useEffect(() => {
    if (uncertain) retryButton.current?.focus();
  }, [uncertain]);

  function prepareInvite(e: React.FormEvent) {
    e.preventDefault();
    if (loading || uncertain) return;
    const recipient = normalizeInviteRecipient(email);
    if (!recipient) { setFailure('Confira o e-mail do convidado.'); return; }
    setFailure('');
    setReviewEmail(recipient);
  }

  function editEmail() {
    setReviewEmail('');
    setFailure('');
    requestAnimationFrame(() => document.getElementById(emailId)?.focus());
  }

  async function handleSendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (uncertain) return;
    setFailure('');
    const recipient = reviewEmail;
    if (!user || !recipient) {
      setFailure(!user ? 'Sua sessão expirou. Entre novamente.' : 'Informe o e-mail do convidado.');
      return;
    }
    const finish = gate.current.begin();
    if (!finish) return;
    setLoading(true);
    const unconfirmed = () => {
      setUncertain(true);
      setReviewEmail('');
      setFailure('O Divvy não confirmou a criação do link. Ao gerar novamente para esse e-mail, um link anterior será substituído.');
    };
    try {
      const response = await fetch('/api/invite/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ divvyId, email: recipient }),
      });
      const body = await response.json().catch(() => null);
      const result = inviteReceipt(response.status, body, divvyId, recipient);
      if (result.kind === 'rejected') { setFailure(result.message); return; }
      if (result.kind === 'uncertain') { unconfirmed(); return; }
      setEmail(recipient);
      setInviteLink(new URL(result.path, window.location.origin).href);
      setAccepted(result.emailAccepted);
    } catch {
      unconfirmed();
    } finally {
      finish();
      setLoading(false);
    }
  }

  function selectInviteLink() {
    inviteInput.current?.focus();
    inviteInput.current?.select();
  }

  async function copyToClipboard() {
    if (!inviteLink) return;
    const revision = resultRevision.current;
    const copied = await copyInviteLink(inviteLink, navigator.clipboard);
    if (resultRevision.current !== revision) return;
    if (!copied) {
      setCopiedToClipboard(false);
      setCopyHint('Link selecionado. Use a opção Copiar do seu dispositivo.');
      selectInviteLink();
      return;
    }
    setCopiedToClipboard(true);
    setTimeout(() => { if (resultRevision.current === revision) setCopiedToClipboard(false); }, 2000);
    setCopyHint('Link copiado.');
  }

  async function copyShareMessage() {
    if (!inviteLink) return;
    const revision = resultRevision.current;
    const copied = await copyInviteLink(inviteShareMessage(divvyName, inviteLink), navigator.clipboard);
    if (resultRevision.current !== revision) return;
    if (copied) {
      setShareHint('Mensagem com link copiada.');
    } else {
      shareText.current?.focus();
      shareText.current?.select();
      setShareHint('Mensagem selecionada. Copie pelo seu dispositivo.');
    }
  }

  function startAnotherInvite() {
    resultRevision.current += 1;
    setEmail('');
    setReviewEmail('');
    setInviteLink('');
    setShowQR(false);
    setQrCodeUrl('');
    setQRError(false);
    setFailure('');
    setCopyHint('');
    setShareHint('');
    setCopiedToClipboard(false);
    requestAnimationFrame(() => document.getElementById(emailId)?.focus());
  }

  function handleClose() {
    if (gate.current.busy) return;
    onClose();
  }

  const handleWhatsApp = () => {
    const text = `Venha participar do grupo "${divvyName}" no Divvy! ${inviteLink}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  if (!isOpen) return null;
  return (
    <dialog ref={dialogRef} aria-labelledby={dialogTitleId} aria-modal="true"
      className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border bg-white text-gray-900 shadow-2xl backdrop:bg-black/60 dark:border-dark-700 dark:bg-dark-800 dark:text-white"
      onCancel={event => { event.preventDefault(); handleClose(); }}>
      <div className="flex items-start justify-between gap-3 border-b p-5 dark:border-dark-700">
        <h3 id={dialogTitleId} className="min-w-0 break-words text-lg font-bold">
          {inviteLink ? 'Link do convite' : `Convidar membro para ${divvyName}`}
        </h3>
        <button type="button" onClick={handleClose} disabled={loading} className="rounded border px-2 py-1 text-sm disabled:opacity-50">
          Fechar
        </button>
      </div>
      <div className="p-5">
      {!inviteLink ? (
        <form onSubmit={reviewEmail ? handleSendInvite : prepareInvite} className="space-y-4" aria-busy={loading}>
          {reviewEmail ? <div className="space-y-2 rounded border p-3">
            <h4 ref={reviewHeading} tabIndex={-1} className="font-semibold">Confira o convite</h4>
            <p className="break-words text-sm">Grupo: <strong>{divvyName}</strong></p>
            <p className="break-words text-sm">E-mail: <strong>{reviewEmail}</strong></p>
            <p className="text-sm">Ao confirmar, o Divvy tentará enviar o convite por e-mail. Se já existir um link deste grupo para este e-mail, ele será substituído.</p>
          </div> : <Input
            id={emailId}
            label="E-mail do convidado"
            disabled={loading || uncertain}
            type="email"
            value={email}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            placeholder="usuario@email.com"
            required
          />}
          {failure && <p role="alert" className="text-sm text-red-700">{failure}</p>}
          {uncertain && <button ref={retryButton} type="button" className="text-sm underline" onClick={() => {
            setUncertain(false);
            requestAnimationFrame(() => document.getElementById(emailId)?.focus());
            setFailure('Ao gerar um novo link, o anterior para esse e-mail deixará de funcionar.');
          }}>Preparar novo link</button>}
          <div className="flex gap-3 mt-4">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={reviewEmail ? editEmail : handleClose}
            >
              {reviewEmail ? 'Alterar e-mail' : 'Cancelar'}
            </Button>
            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={loading}
              disabled={!email.trim() || loading || uncertain}
            >
              {reviewEmail ? 'Gerar e enviar convite' : 'Revisar convite'}
            </Button>
          </div>
        </form>
      ) : (
        <div key={inviteLink} className="space-y-6">
          <div className="flex flex-col items-center justify-center">
            <SuccessCheck />
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-2">Convite Gerado!</p>
            <p className="text-sm text-gray-500 text-center mb-4">{accepted ? 'Envio aceito pelo provedor para ' : 'Envio não confirmado. Compartilhe o link com '}{email}. Ele vale por sete dias e exige a conta convidada.</p>
            
            <button type="button" className="text-sm underline" aria-expanded={showQR}
              onClick={() => { setShowQR(current => !current); setQRError(false); }}>
              {showQR ? 'Ocultar QR Code' : 'Exibir QR Code'}
            </button>
            {showQR && (qrCodeUrl ? <div className="mt-2 rounded border bg-white p-3">
              <img src={qrCodeUrl} alt="QR Code do convite" className="h-40 w-40" />
              <p className="text-xs text-gray-600">Escaneie para abrir o convite.</p>
            </div> : qrError ? <p role="status" className="text-sm">Não foi possível gerar o QR Code. Você ainda pode copiar o link.</p>
              : <p role="status" className="text-sm">Preparando o QR Code…</p>)}
          </div>

          <div className="bg-gray-50 dark:bg-dark-900 p-4 rounded-xl border border-gray-100 dark:border-dark-700">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                ref={inviteInput}
                type="text"
                value={inviteLink}
                aria-label="Link do convite"
                readOnly
                className="min-w-0 flex-1 px-3 py-2 border border-gray-200 dark:border-dark-600 rounded-lg bg-white dark:bg-dark-800 text-sm text-gray-600 dark:text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gray-700"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void copyToClipboard()}
                aria-label="Copiar link do convite"
              >
                {copiedToClipboard ? 'Copiado' : <><Copy size={16} aria-hidden="true" /> Copiar link</>}
              </Button>
            </div>
            <button type="button" className="mt-2 text-sm underline" onClick={() => {
              selectInviteLink();
              setCopyHint('Link selecionado. Use a opção Copiar do seu dispositivo.');
            }}>Selecionar link</button>
            <p role="status" className="mt-1 text-sm text-gray-700 dark:text-gray-300">{copyHint}</p>
          </div>

          <details className="space-y-2 rounded border p-3 text-sm">
            <summary>Mensagem pronta para enviar</summary>
            <label className="block">Mensagem com link
              <textarea ref={shareText} className="mt-1 block w-full rounded border bg-transparent p-2" readOnly rows={4}
                value={inviteShareMessage(divvyName, inviteLink)} />
            </label>
            <button type="button" className="rounded border px-3 py-1" onClick={() => void copyShareMessage()}>Copiar mensagem com link</button>
            <p role="status">{shareHint}</p>
          </details>
          <div className="grid grid-cols-1 gap-3">
            <button
              type="button"
              onClick={handleWhatsApp}
              className="flex items-center justify-center gap-2 p-3 rounded-lg bg-green-50 hover:bg-green-100 text-green-700 transition-colors border border-green-200 font-semibold"
            >
              <Share2 size={18} /> Compartilhar no WhatsApp
            </button>
          </div>

          <button type="button" className="rounded border px-3 py-2" onClick={startAnotherInvite}>Preparar outro convite</button>
          <Button
            type="button"
            variant="primary"
            fullWidth
            onClick={handleClose}
          >
            Concluir
          </Button>
        </div>
      )}
      </div>
    </dialog>
  );
}
