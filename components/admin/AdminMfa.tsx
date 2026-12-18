'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';

type Factor = { id: string; friendly_name?: string };

export default function AdminMfa({ onVerified }: { onVerified: () => void }) {
  const { user } = useAuth();
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [factorId, setFactorId] = useState('');
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const { data, error } = await supabase.auth.mfa.listFactors();
        if (error) throw error;
        if (current) {
          setFactors(data.totp);
          setFactorId(data.totp[0]?.id ?? '');
        }
      } catch {
        if (current) setError('Não foi possível consultar os autenticadores. Recarregue a página.');
      }
    }
    void load();
    return () => { current = false; };
  }, []);

  async function submit() {
    if (lock.current || !factors || !user) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const session = await supabase.auth.getSession();
      if (session.error || session.data.session?.user.id !== user.id) {
        setError('A sessão mudou. Entre novamente.');
        return;
      }
      if (!factorId) {
        const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Divvy' });
        if (error || !data?.totp?.qr_code?.startsWith('data:image/svg+xml')) {
          throw new Error('Cadastro indisponível');
        }
        setQr(data.totp.qr_code);
        setFactorId(data.id);
        return;
      }
      if (!/^\d{6}$/.test(code)) {
        setError('Informe os seis números do código.');
        return;
      }
      const { data, error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (error || !data?.access_token) throw new Error('Verificação indisponível');
      setQr('');
      const updated = await supabase.auth.getSession();
      if (updated.error || updated.data.session?.user.id !== user.id ||
          updated.data.session.access_token !== data.access_token) {
        setError('A sessão não foi atualizada. Entre novamente.');
        return;
      }
      onVerified();
    } catch {
      setError(factorId
        ? 'Não foi possível confirmar. Verifique o código atual do autenticador e tente novamente.'
        : 'Não foi possível cadastrar o autenticador. Tente novamente.');
    } finally {
      setCode('');
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <main className="mx-auto max-w-md px-5 py-12 text-gray-900 dark:text-gray-100">
      <h1 className="text-2xl font-bold">Verificação em duas etapas</h1>
      <p className="mt-3">Para acessar a administração do Divvy, confirme sua identidade com um aplicativo autenticador.</p>
      {!factors && !error && <p role="status">Consultando autenticadores…</p>}
      {factors && (
        <form className="mt-6 space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }} aria-busy={busy}>
          {qr && (
            <div>
              <p>Escaneie o QR Code no autenticador. Não compartilhe esta imagem nem o código.</p>
              <img src={qr} alt="QR Code para cadastrar o Divvy no autenticador" className="mx-auto mt-3 w-56 max-w-full bg-white p-3" />
            </div>
          )}
          {factors.length > 1 && (
            <label className="block">Autenticador
              <select disabled={busy} value={factorId} onChange={event => { setFactorId(event.target.value); setCode(''); }}
                className="block w-full rounded-lg border bg-transparent p-3">
                {factors.map((factor, i) => <option key={factor.id} value={factor.id}>{factor.friendly_name || 'Autenticador ' + (i + 1)}</option>)}
              </select>
            </label>
          )}
          {factorId && (
            <label className="block">Código de seis dígitos
              <input type="text" autoComplete="one-time-code" inputMode="numeric" required maxLength={6}
                disabled={busy} value={code} onChange={event => setCode(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-transparent p-3 text-lg tracking-widest" />
            </label>
          )}
          <button disabled={busy} type="submit" className="w-full rounded-lg bg-teal-800 p-3 font-medium text-white disabled:opacity-60">
            {busy ? 'Aguarde…' : factorId ? 'Confirmar código' : 'Cadastrar autenticador'}
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-4 text-red-700 dark:text-red-300">{error}</p>}
    </main>
  );
}
