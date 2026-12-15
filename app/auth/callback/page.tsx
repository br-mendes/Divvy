'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect,useRef,useState } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { callbackFailures, callbackPresentation, confirmsCallbackSession, type CallbackFailure } from '@/lib/oauthCallbackPresentation';

async function syncCookieSession(session:Session,signal:AbortSignal) {
  const res=await fetch('/api/auth/session',{
    method:'POST', credentials:'same-origin', signal,
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({access_token:session.access_token,refresh_token:session.refresh_token}),
  });
  return confirmsCallbackSession(res.ok,await res.json().catch(()=>null));
}

export default function AuthCallbackPage() {
  const router=useRouter();
  const [error,setError]=useState<CallbackFailure|null>(null);
  const [attempt,setAttempt]=useState(0);
  const [login,setLogin]=useState('/auth/login');
  const heading=useRef<HTMLHeadingElement>(null);

  useEffect(()=>{
    if(error) heading.current?.focus();
  },[error]);

  useEffect(()=>{
    const attemptController=new AbortController();
    const {signal}=attemptController;
    const page=callbackPresentation(window.location.search,window.location.hash);
    setLogin(page.login);
    if(page.failure) { setError(page.failure); return; }

    let claimed=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let fallback:ReturnType<typeof setTimeout>|undefined;
    let unsubscribe:(()=>void)|undefined;
    function finish(result:CallbackFailure|null) {
      if(signal.aborted) return;
      attemptController.abort();
      clearTimeout(timer);
      clearTimeout(fallback);
      unsubscribe?.();
      if(result) setError(result);
      else router.replace(page.next);
    }
    async function finalize(session:Session) {
      if(signal.aborted||claimed) return;
      claimed=true;
      try {
        finish(await syncCookieSession(session,signal)?null:'session');
      } catch {
        finish('session');
      }
    }

    timer=setTimeout(()=>finish('timeout'),15000);
    void (async()=>{
      try {
        if(!supabase) return finish('session');
        const {data,error}=await supabase.auth.getSession();
        if(signal.aborted) return;
        if(error) return finish('session');
        if(data.session) return void finalize(data.session);
        // Don't await network requests while the Supabase auth callback holds its lock.
        const {data:{subscription}}=supabase.auth.onAuthStateChange((event:AuthChangeEvent,session:Session|null)=>{
          if((event==='SIGNED_IN'||event==='INITIAL_SESSION')&&session&&!signal.aborted&&!fallback) {
            fallback=setTimeout(()=>void finalize(session),0);
          }
        });
        unsubscribe=()=>subscription.unsubscribe();
      } catch {
        finish('session');
      }
    })();
    return ()=>{
      attemptController.abort();
      clearTimeout(timer);
      clearTimeout(fallback);
      unsubscribe?.();
    };
  },[attempt,router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gray-50 p-6 text-center">
      {error ? <section className="max-w-md space-y-4 rounded-lg border border-gray-200 bg-white p-5">
        <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold text-gray-900">Acesso não concluído</h1>
        <p role="alert" className="text-gray-700">{callbackFailures[error]}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {(error==='session'||error==='timeout')&&<button type="button" className="rounded border px-4 py-2"
            onClick={()=>{setError(null);setAttempt(n=>n+1);}}>Tentar novamente</button>}
          <Link href={login} className="rounded border px-4 py-2 underline" replace>Voltar ao login</Link>
        </div>
      </section> : <div role="status">
        <div aria-hidden="true" className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600 motion-reduce:animate-none" />
        <h1 className="text-xl font-semibold text-gray-700">Confirmando seu acesso…</h1>
        <p className="mt-2 text-gray-600">Aguarde a confirmação da sessão do Divvy.</p>
      </div>}
    </main>
  );
}
