"use client";

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import Input from '@/components/common/Input';
import DivvyLogo from '@/components/branding/DivvyLogo';
import StaticPageLinks from '@/components/common/StaticPageLinks';

type Gate = 'checking' | 'ready' | 'invalid' | 'error';

export default function UpdatePassword() {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>('checking');
  const [attempt, setAttempt] = useState(0);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const [failure, setFailure] = useState('');
  const lock = useRef(false);
  const confirmationInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (current) setGate(error ? 'error' : data.session ? 'ready' : 'invalid');
      } catch {
        if (current) setGate('error');
      }
    })();
    return () => { current = false; };
  }, [attempt]);

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (gate !== 'ready' || lock.current || !password) return;
    setFailure('');
    if (password !== confirmation) {
      setMismatch(true);
      confirmationInput.current?.focus();
      return;
    }
    setMismatch(false);
    lock.current = true;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error || !data.user) throw new Error('Update not confirmed');
      setPassword('');
      setConfirmation('');
      router.replace('/dashboard');
    } catch {
      setFailure('Não foi possível confirmar a atualização. Confira sua nova senha e tente novamente.');
      lock.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="bg-white p-8 rounded-lg shadow-md border border-gray-100">
          <div className="text-center mb-8">
            <DivvyLogo className="mx-auto w-16 h-16" />
            <h1 className="text-2xl font-bold mt-4 text-gray-900">Nova senha</h1>
            {gate === 'ready' && <p className="text-gray-600 text-sm mt-1">Digite e confirme sua nova senha.</p>}
          </div>
          {gate === 'checking' && <p role="status">Verificando a sessão…</p>}
          {gate === 'error' && <div className="space-y-3">
            <p role="alert" className="text-sm text-red-700">Não foi possível verificar a sessão.</p>
            <Button type="button" variant="outline" onClick={() => { setGate('checking'); setAttempt(previous => previous + 1); }}>Tentar novamente</Button>
          </div>}
          {gate === 'invalid' && <div className="space-y-3">
            <p role="alert" className="text-sm text-red-700">O link pode ter expirado ou a sessão não está disponível. Se você recebeu outro link, abra o mais recente.</p>
            <Link href="/auth/login" className="text-sm underline">Voltar para o login</Link>
          </div>}
          {gate === 'ready' && <form onSubmit={handleUpdate} className="space-y-4" aria-busy={loading}>
            <Input label="Nova senha" type="password" autoComplete="new-password" value={password}
              onChange={event => { setPassword(event.currentTarget.value); setMismatch(false); }}
              disabled={loading} showPasswordToggle required />
            <Input label="Confirme a nova senha" type="password" autoComplete="new-password" value={confirmation}
              onChange={event => { setConfirmation(event.currentTarget.value); setMismatch(false); }}
              ref={confirmationInput} error={mismatch ? 'As senhas não conferem.' : undefined} disabled={loading} required />
            {mismatch && <span role="status" className="sr-only">As senhas não conferem.</span>}
            {failure && <p role="alert" className="text-sm text-red-700">{failure}</p>}
            <Button type="submit" fullWidth isLoading={loading} disabled={loading}>Atualizar senha</Button>
          </form>}
        </div>
        <div className="mt-6">
          <StaticPageLinks className="text-xs text-gray-500" linkClassName="hover:text-brand-600" />
        </div>
      </div>
    </main>
  );
}
