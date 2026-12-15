
"use client";

import React, { useState, useEffect, useRef, useId } from 'react';
import { createMutationGate } from '@/lib/mutationGate';
import { inviteReceipt } from '@/lib/inviteReceipt';
import { copyInviteLink } from '@/lib/inviteClipboard';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import SuccessCheck from '../ui/SuccessCheck';
import toast from 'react-hot-toast';
import { Copy, Share2 } from 'lucide-react';
import QRCode from 'qrcode';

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
  const [failure, setFailure] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copiedToClipboard, setCopiedToClipboard] = useState(false);

  useEffect(() => {
    if (!inviteLink) return;
    let active = true;
    QRCode.toDataURL(inviteLink).then(url => {
      if (active) setQrCodeUrl(url);
    }).catch(() => { /* The link is still usable. */ });
    return () => { active = false; };
  }, [inviteLink]);

  async function handleSendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (uncertain) return;
    setFailure('');
    const recipient = email.trim().toLowerCase();
    if (!user || !recipient) {
      setFailure(!user ? 'Sua sessão expirou. Entre novamente.' : 'Informe o e-mail do convidado.');
      return;
    }
    const finish = gate.current.begin();
    if (!finish) return;
    setLoading(true);
    const unconfirmed = () => {
      setUncertain(true);
      setFailure('O Divvy não confirmou a criação do link. Ao gerar novamente para esse e-mail, um link anterior será substituído.');
    };
    try {
      const response = await fetch('/api/invite/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ divvyId, email: recipient }),
      });
      const result = inviteReceipt(response.status, await response.json().catch(() => null));
      if (result.kind === 'rejected') { setFailure(result.message); return; }
      if (result.kind === 'uncertain') { unconfirmed(); return; }
      setEmail(recipient);
      setInviteLink(new URL(result.path, window.location.origin).href);
      toast.success('Link criado. Compartilhe com a pessoa convidada.');
    } catch {
      unconfirmed();
    } finally {
      finish();
      setLoading(false);
    }
  }

  async function copyToClipboard() {
    if (!inviteLink) return;
    if (!await copyInviteLink(inviteLink, navigator.clipboard)) {
      setCopiedToClipboard(false);
      toast.error('Não foi possível copiar automaticamente. Selecione e copie o link manualmente.');
      return;
    }
    setCopiedToClipboard(true);
    setTimeout(() => setCopiedToClipboard(false), 2000);
    toast.success('Link copiado!');
  }

  function handleClose() {
    if (gate.current.busy) return;
    onClose();
  }

  const handleWhatsApp = () => {
    const text = `Venha participar do grupo "${divvyName}" no Divvy! ${inviteLink}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={inviteLink ? '' : `Convidar membro para ${divvyName}`}
    >
      {!inviteLink ? (
        <form onSubmit={handleSendInvite} className="space-y-4" aria-busy={loading}>
          <Input
            id={emailId}
            label="E-mail do convidado"
            disabled={loading || uncertain}
            type="email"
            value={email}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            placeholder="usuario@email.com"
            required
          />
          {failure && <p role="alert" className="text-sm text-red-700">{failure}</p>}
          {uncertain && <button type="button" className="text-sm underline" onClick={() => {
            setUncertain(false);
            setFailure('Ao gerar um novo link, o anterior para esse e-mail deixará de funcionar.');
          }}>Preparar novo link</button>}
          <div className="flex gap-3 mt-4">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={handleClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={loading}
              disabled={!email.trim() || loading || uncertain}
            >
              Gerar link
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col items-center justify-center">
            <SuccessCheck />
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-2">Convite Gerado!</p>
            <p className="text-sm text-gray-500 text-center mb-4">Compartilhe o link com {email}. Ele vale por sete dias e exige a conta convidada.</p>
            
            {qrCodeUrl && (
                <div className="p-3 bg-white rounded-xl border border-gray-200 shadow-sm mb-4">
                    <img src={qrCodeUrl} alt="QR Code do Convite" className="w-40 h-40" />
                </div>
            )}
            <p className="text-xs text-gray-400">Escaneie para entrar no grupo</p>
          </div>

          <div className="bg-gray-50 dark:bg-dark-900 p-4 rounded-xl border border-gray-100 dark:border-dark-700">
            <div className="flex gap-2">
              <input
                type="text"
                value={inviteLink}
                aria-label="Link do convite"
                readOnly
                className="flex-1 px-3 py-2 border border-gray-200 dark:border-dark-600 rounded-lg bg-white dark:bg-dark-800 text-sm text-gray-600 dark:text-gray-300 focus:outline-none"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void copyToClipboard()}
                aria-label="Copiar link do convite"
              >
                {copiedToClipboard ? 'Copiado' : <Copy size={16} />}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <button
              onClick={handleWhatsApp}
              className="flex items-center justify-center gap-2 p-3 rounded-lg bg-green-50 hover:bg-green-100 text-green-700 transition-colors border border-green-200 font-semibold"
            >
              <Share2 size={18} /> Compartilhar no WhatsApp
            </button>
          </div>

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
    </Modal>
  );
}
