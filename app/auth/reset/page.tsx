'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { passwordResetRedirect } from '@/lib/passwordResetRedirect';

export default function ResetPasswordPage() {
  const [state, setState] = useState('idle');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'busy' || state === 'sent') return;
    const email = String(new FormData(event.currentTarget).get('email')).trim();
    setState('busy');
    try {
      const redirectTo = passwordResetRedirect(
        process.env.NEXT_PUBLIC_DIVVY_PREVIEW_ACTIVE === '1',
        process.env.NEXT_PUBLIC_DIVVY_PREVIEW_RESET_ENABLED === '1',
        window.location.origin,
        process.env.NEXT_PUBLIC_SITE_URL,
      );
      if (!redirectTo) { setState('unavailable'); return; }
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      setState(error ? 'error' : 'sent');
    } catch { setState('error'); }
  }
  return <main className="mx-auto max-w-md p-6">
    <h1 className="text-xl font-semibold">Recuperar senha</h1>
    <form onSubmit={submit} className="my-6 space-y-4">
      <label>E-mail da conta<input required name="email" type="email" autoComplete="email"
        className="block w-full rounded border p-3 text-gray-900" /></label>
      <button disabled={state === 'busy' || state === 'sent'} className="rounded bg-purple-700 p-3 text-white disabled:opacity-60">
        {state === 'busy' ? 'Solicitando…' : 'Enviar link de recuperação'}
      </button>
      <p role="status">{state === 'sent' ? 'Se houver uma conta elegível, você receberá um link por e-mail. Abra-o neste navegador.' :
        state === 'unavailable' ? 'A recuperação de senha não está habilitada neste endereço de homologação.' :
        state === 'error' ? 'Não foi possível concluir a solicitação. Tente de novo mais tarde.' : ''}</p>
    </form>
    <Link href="/auth/login" className="underline">Voltar ao login</Link>
  </main>;
}
