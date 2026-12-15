"use client";

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import Input from '@/components/common/Input';
import DivvyLogo from '@/components/branding/DivvyLogo';
import StaticPageLinks from '@/components/common/StaticPageLinks';

import { passwordIssue, recoveryUpdateIssue } from './recoveryPresentation';

type Gate = 'checking' | 'ready' | 'invalid' | 'error' | 'saved';

export default function UpdatePassword() {
  const [gate, setGate] = useState<Gate>('checking');
  const [attempt, setAttempt] = useState(0);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState<{field:'password'|'confirmation'; message:string} | null>(null);
  const [failure, setFailure] = useState('');
  const lock = useRef(false);
  const confirmationInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const savedHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (gate === 'saved') savedHeading.current?.focus();
  }, [gate]);

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!current) return;
        if (error) setGate(recoveryUpdateIssue(error) === 'session' ? 'invalid' : 'error');
        else setGate(data.session ? 'ready' : 'invalid');
      } catch {
        if (current) setGate('error');
      }
    })();
    return () => { current = false; };
  }, [attempt]);

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (gate !== 'ready' || lock.current) return;
    setFailure('');
    setFieldError(null);
    const issue = passwordIssue(password, confirmation);
    if (issue === 'missing') {
      setFieldError({field:'password',message:'Digite uma nova senha.'});
      passwordInput.current?.focus();
      return;
    }
    if (issue === 'mismatch') {
      setFieldError({field:'confirmation',message:'As senhas não conferem.'});
      confirmationInput.current?.focus();
      return;
    }
    lock.current = true;
    setLoading(true);
    let focusPassword = false;
    try {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) {
        const problem = recoveryUpdateIssue(error);
        switch (problem) {
          case 'session':
            setPassword('');
            setConfirmation('');
            setGate('invalid');
            return;
          case 'weak':
          case 'same': {
            const same = problem === 'same';
            setFieldError({field:'password',message:same ? 'Escolha uma senha diferente da atual.' : 'Escolha uma senha mais forte, de preferência longa e exclusiva.'});
            focusPassword = true;
            return;
          }
          case 'limit':
            setFailure('Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.');
            return;
          default:
            throw error;
        }
      }
      if (!data.user) throw new Error('Update not confirmed');
      setPassword('');
      setConfirmation('');
      setGate('saved');
    } catch {
      setFailure('Não foi possível confirmar a atualização. Verifique sua conexão antes de tentar novamente.');
    } finally {
      lock.current = false;
      setLoading(false);
      if (focusPassword) requestAnimationFrame(() => passwordInput.current?.focus());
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
            <p role="alert" className="text-sm text-red-700">Não foi possível usar esta sessão para atualizar a senha. Abra o link mais recente, se tiver recebido um, ou volte ao login.</p>
            <div className="flex flex-wrap gap-3 text-sm"><Link href="/auth/reset" className="underline">Ver opções de recuperação</Link><Link href="/auth/login" className="underline">Voltar para o login</Link></div>
          </div>}
          {gate === 'saved' && <section className="space-y-3 text-sm text-gray-700">
            <h2 ref={savedHeading} tabIndex={-1} className="text-lg font-semibold text-green-800">Senha atualizada</h2>
            <p>Use a nova senha na próxima vez que entrar com e-mail.</p>
            <Link href="/dashboard" className="inline-block rounded-md bg-black px-4 py-2 text-white">Continuar para o Divvy</Link>
          </section>}
          {gate === 'ready' && <form onSubmit={handleUpdate} className="space-y-4" aria-busy={loading}>
            <Input label="Nova senha" type="password" autoComplete="new-password" value={password}
              onChange={event => { setPassword(event.currentTarget.value); setFieldError(null); setFailure(''); }}
              ref={passwordInput} error={fieldError?.field === 'password' ? fieldError.message : undefined}
              helperText="Use uma senha longa e exclusiva. Você pode colar uma senha do seu gerenciador."
              disabled={loading} showPasswordToggle required />
            <Input label="Confirme a nova senha" type="password" autoComplete="new-password" value={confirmation}
              onChange={event => { setConfirmation(event.currentTarget.value); if (fieldError?.field === 'confirmation') setFieldError(null); setFailure(''); }}
              ref={confirmationInput} error={fieldError?.field === 'confirmation' ? fieldError.message : undefined} disabled={loading} required />
            {fieldError && <span role="status" className="sr-only">{fieldError.message}</span>}
            {failure && <p role="alert" className="text-sm text-red-700">{failure}</p>}
            <Button type="submit" fullWidth isLoading={loading} disabled={loading}>{loading ? 'Atualizando senha…' : 'Atualizar senha'}</Button>
          </form>}
        </div>
        <div className="mt-6">
          <StaticPageLinks className="text-xs text-gray-500" linkClassName="hover:text-brand-600" />
        </div>
      </div>
    </main>
  );
}
