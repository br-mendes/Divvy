'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { ProfileNameExitMode } from '@/lib/profileSettingsView';
import ProfileForm from '@/components/settings/ProfileForm';
import PaymentMethodsForm from '@/components/settings/PaymentMethodsForm';

export default function ProfileClient({ paymentMethodsEnabled = false }: { paymentMethodsEnabled?: boolean }) {
  const router = useRouter();
  const [exitMode,setExitMode] = useState<ProfileNameExitMode>('clear');
  const [showExit,setShowExit] = useState(false);
  const stay=useRef<HTMLButtonElement>(null);
  const back=useRef<HTMLAnchorElement>(null);
  const exitTitle=useId();
  useEffect(()=>{
    if(exitMode==='clear') setShowExit(false);
    else if(showExit) stay.current?.focus();
  },[showExit,exitMode]);
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Perfil</h1>
        <Link ref={back} className="text-sm underline" href="/dashboard"
          onNavigate={event=>{
            if(exitMode==='clear') return;
            event.preventDefault();
            setShowExit(true);
          }}>Voltar ao painel</Link>
      </header>
      {showExit&&exitMode!=='clear'&&<section aria-labelledby={exitTitle} className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <h2 id={exitTitle} className="font-semibold">Voltar ao painel?</h2>
        <p>{exitMode==='working' ? 'Aguarde a verificação ou o envio do nome terminar.'
          : exitMode==='unconfirmed' ? 'O envio do nome ainda não foi confirmado. Se sair, a edição local não será mantida.'
          : 'Sua edição do nome não foi salva. Se sair, ela será descartada.'}</p>
        <div className="flex flex-wrap gap-2">
          <button ref={stay} type="button" className="rounded border px-3 py-2"
            onClick={()=>{setShowExit(false);back.current?.focus();}}>Continuar no perfil</button>
          {exitMode!=='working'&&<button type="button" className="rounded border px-3 py-2"
            onClick={()=>{setShowExit(false);router.push('/dashboard');}}>{exitMode==='unconfirmed'?'Sair sem conferir':'Descartar e voltar ao painel'}</button>}
        </div>
      </section>}
      <ProfileForm onExitModeChange={setExitMode} />
      {paymentMethodsEnabled && <PaymentMethodsForm />}
    </main>
  );
}
