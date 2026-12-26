
"use client";

import React, { useState, useRef, useEffect, useId } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { PROFILE_NAME_LIMIT, profileNameDraft, profileNameExitMode, type ProfileNameExitMode, profileNameReceipt, profileSignInMethods, profileVisibleName, validProfileVisibleRow } from '@/lib/profileSettingsView';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { User, Camera, Trash2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function ProfileForm({ allowAvatarChanges = false, onExitModeChange }: { allowAvatarChanges?: boolean; onExitModeChange?:(mode:ProfileNameExitMode)=>void }) {
  const { user, loading: authLoading } = useAuth();
  return <ScopedProfileForm key={user?.id ?? ''} user={user} authLoading={authLoading} allowAvatarChanges={allowAvatarChanges} onExitModeChange={onExitModeChange} />;
}

function ScopedProfileForm({user, authLoading, allowAvatarChanges, onExitModeChange}: {
  user: ReturnType<typeof useAuth>['user']; authLoading: boolean; allowAvatarChanges: boolean;
  onExitModeChange?:(mode:ProfileNameExitMode)=>void;
}) {
  const id = useId();
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const savingName = useRef(false);
  const [name, setName] = useState('');
  const [savedName, setSavedName] = useState('');
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<'idle' | 'saved' | 'unconfirmed' | 'not-saved' | 'check-error'>('idle');
  const email = user?.email || '';
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const emailPending = useRef(false);
  const liveEmail = useRef(email);
  useEffect(()=>{liveEmail.current=email;},[email]);
  const [emailNotice, setEmailNotice] = useState('');
  const [checkingName, setCheckingName] = useState(false);
  const draft = profileNameDraft(name, savedName);
  const exitMode = loadStatus === 'ready'
    ? profileNameExitMode(draft,loading,checkingName,pendingName!==null) : 'clear';
  const hasUnfinishedEdit = exitMode !== 'clear';
  useEffect(()=>{onExitModeChange?.(exitMode);},[exitMode,onExitModeChange]);

  useEffect(() => {
    if (!hasUnfinishedEdit) return;
    function warnOnExit(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warnOnExit);
    return () => window.removeEventListener('beforeunload', warnOnExit);
  }, [hasUnfinishedEdit]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoadStatus('loading');
    setSaveFeedback('idle');
    setPendingName(null);
    setEmailNotice('');

    async function loadProfileData() {
      if (!user) return;
      try {
        const { data: profile, error } = await supabase
          .from('userprofiles')
          .select(allowAvatarChanges ? 'id,fullname,displayname,avatarurl' : 'id,fullname,displayname')
          .eq('id', user.id)
          .maybeSingle();

        if (error || !validProfileVisibleRow(profile, user.id, allowAvatarChanges)) throw new Error('Perfil não confirmado');
        if (!active) return;
        const currentName = profileVisibleName(profile, user.user_metadata?.full_name);
        setName(currentName);
        setSavedName(currentName.trim());
        setLoadedUserId(user.id);
        if (allowAvatarChanges) setAvatarUrl(profile?.avatarurl || user.user_metadata?.avatar_url || null);
        setLoadStatus('ready');
      } catch {
        if (active) setLoadStatus('error');
      }
    }

    void loadProfileData();
    return () => { active = false; };
  }, [user?.id, retry, allowAvatarChanges]);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setAvatarLoading(true);
      if (!event.target.files || event.target.files.length === 0) return;
      if (!user) return;

      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      const fileName = `avatars/${user.id}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      const { error: updateError } = await supabase
        .from('userprofiles')
        .update({ 
            avatarurl: publicUrl,
            updatedat: new Date().toISOString()
        })
        .eq('id', user.id);

      if (updateError) throw updateError;
      
      setAvatarUrl(publicUrl);
      toast.success('Foto de perfil atualizada!');
    } catch (error: any) {
      console.error(error);
      toast.error('Erro ao fazer upload: ' + error.message);
    } finally {
      setAvatarLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteAvatar = async () => {
      if (!user || !confirm("Remover foto de perfil?")) return;
      setAvatarLoading(true);
      try {
          const { error } = await supabase.from('userprofiles').update({ avatarurl: null }).eq('id', user.id);
          if (error) throw error;
          setAvatarUrl(null);
          toast.success("Foto removida.");
      } catch (error: any) {
          toast.error("Erro: " + error.message);
      } finally {
          setAvatarLoading(false);
      }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const draft = profileNameDraft(name, savedName);
    if (!user || loadStatus !== 'ready' || loadedUserId !== user.id || savingName.current || pendingName || draft.error || !draft.changed) return;
    const nextName = draft.value;
    setSaveFeedback('idle');
    savingName.current = true;
    setLoading(true);
    try {
      const { data: savedProfile, error } = await supabase
        .from('userprofiles')
        .upsert({
          id: user.id,
          email: user.email,
          fullname: nextName,
          displayname: nextName,
          updatedat: new Date().toISOString()
        }, { onConflict: 'id' })
        .select('id,displayname')
        .maybeSingle();

      if (error || profileNameReceipt(savedProfile, user.id, nextName) !== 'confirmed') {
        throw new Error('Nome não confirmado');
      }
      setSavedName(nextName);
      setName(nextName);
      setSaveFeedback('saved');
    } catch {
      setPendingName(nextName);
      setSaveFeedback('unconfirmed');
    } finally {
      savingName.current = false;
      setLoading(false);
    }
  };

  async function verifySavedName() {
    if (!user || loadedUserId !== user.id || savingName.current || !pendingName) return;
    const requested = pendingName;
    savingName.current = true;
    setCheckingName(true);
    try {
      const { data, error } = await supabase.from('userprofiles').select('id,displayname,fullname').eq('id',user.id).maybeSingle();
      const receipt = profileNameReceipt(data, user.id, requested);
      if (error || receipt === 'invalid' || !validProfileVisibleRow(data, user.id)) throw new Error('Nome não confirmado');
      setPendingName(null);
      if (receipt === 'confirmed') {
        setSavedName(requested);
        setName(requested);
        setSaveFeedback('saved');
      } else {
        setSavedName(profileVisibleName(data, user.user_metadata?.full_name));
        setSaveFeedback('not-saved');
      }
    } catch {
      setSaveFeedback('check-error');
    } finally {
      savingName.current = false;
      setCheckingName(false);
    }
  }

  useEffect(() => {setEmailNotice('');}, [email]);

  async function copyEmail() {
    if (!email || emailPending.current) return;
    emailPending.current = true;
    try {
      await navigator.clipboard.writeText(email);
      if(liveEmail.current===email) setEmailNotice('E-mail copiado.');
    } catch {
      if(liveEmail.current!==email) return;
      emailInput.current?.focus();
      emailInput.current?.select();
      setEmailNotice('E-mail selecionado. Use a opção Copiar do seu dispositivo.');
    } finally {
      emailPending.current = false;
    }
  }

  if (loadStatus !== 'ready' || !user || loadedUserId !== user.id) {
    return (
      <div className="bg-white dark:bg-dark-900 rounded-xl shadow-sm border border-gray-100 dark:border-dark-800 p-6 md:p-8">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">Dados Pessoais</h2>
        {!authLoading && !user ? (
          <div className="space-y-2">
            <p role="status">Sua sessão terminou. Entre novamente para abrir seu perfil.</p>
            <Link className="underline" href="/auth/login?redirect=%2Fprofile">Entrar novamente</Link>
          </div>
        ) : loadStatus === 'error' && user ? (
          <>
            <p role="alert" className="mb-4">Não foi possível carregar os dados do perfil.</p>
            <Button type="button" onClick={() => setRetry((attempt) => attempt + 1)}>Tentar novamente</Button>
          </>
        ) : (
          <p role="status">Carregando dados do perfil…</p>
        )}
      </div>
    );
  }

  const methods = profileSignInMethods(user);

  return (
    <div className="bg-white dark:bg-dark-900 rounded-xl shadow-sm border border-gray-100 dark:border-dark-800 p-6 md:p-8">
      <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-2">
        <User size={24} className="text-brand-600" />
        Dados Pessoais
      </h2>

      {allowAvatarChanges && <div className="flex flex-col items-center mb-8">
        <div className="relative group">
          <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-white dark:border-dark-800 shadow-lg bg-brand-50 dark:bg-brand-900/20 flex items-center justify-center">
             {avatarLoading ? (
                <Loader2 className="animate-spin text-brand-500 w-10 h-10" />
             ) : avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
             ) : (
                <span className="text-4xl text-brand-300 font-bold">
                   {name ? name.charAt(0).toUpperCase() : user?.email?.charAt(0).toUpperCase()}
                </span>
             )}
          </div>
          
          <div className="absolute bottom-0 right-0 flex gap-2">
              <label className="p-2 bg-brand-600 text-white rounded-full cursor-pointer hover:bg-brand-700 shadow-md transition-all hover:scale-105" title="Alterar foto">
                  <Camera size={18} />
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    disabled={avatarLoading}
                  />
              </label>
              {avatarUrl && (
                 <button 
                    type="button"
                    onClick={handleDeleteAvatar}
                    disabled={avatarLoading}
                    className="p-2 bg-red-100 text-red-600 rounded-full hover:bg-red-200 shadow-md transition-all hover:scale-105"
                    title="Remover foto"
                 >
                    <Trash2 size={18} />
                 </button>
              )}
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-2">Clique na câmera para alterar</p>
      </div>}

      <form onSubmit={handleSubmit} className="space-y-6" aria-busy={loading || checkingName}>
        <div className="grid md:grid-cols-2 gap-6">
          <div className="space-y-4">
              <Input
                id={`${id}-name`}
                label="Nome ou Apelido"
                value={name}
                onChange={(e) => { setName(e.target.value); setSaveFeedback('idle'); }}
                disabled={loading || checkingName || !!pendingName}
                aria-invalid={draft.hasDraft && !!draft.error}
                aria-describedby={`${id}-name-feedback ${id}-name-hint ${id}-name-count`}
                autoComplete="nickname"
                required
              />
              <p id={`${id}-name-hint`} className="text-sm text-gray-600 dark:text-gray-400">
                Espaços no início e no fim não são salvos.
              </p>
              <p id={`${id}-name-count`} className={`text-sm tabular-nums ${draft.length > PROFILE_NAME_LIMIT ? 'text-red-700 dark:text-red-300' : 'text-gray-600 dark:text-gray-400'}`}>
                {draft.length} de {PROFILE_NAME_LIMIT} caracteres
              </p>
          </div>
          <div>
            <label htmlFor={`${id}-email`} className="mb-1 block text-sm font-medium">E-mail</label>
            <input id={`${id}-email`} ref={emailInput} value={email} readOnly
              aria-describedby={`${id}-email-help`}
              className="w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 dark:bg-dark-800" />
            <p id={`${id}-email-help`} className="mt-2 text-sm text-gray-600 dark:text-gray-400">O e-mail da conta não pode ser alterado aqui.</p>
            {!!email && <button className="mt-2 text-sm underline" type="button" onClick={()=>void copyEmail()}>Copiar e-mail</button>}
            <p role="status" className="text-sm text-gray-700 dark:text-gray-300">{emailNotice}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" isLoading={loading} disabled={loading || checkingName || !!draft.error || !draft.changed || !!pendingName}>
            Salvar Alterações
          </Button>
          {draft.hasDraft && !pendingName && (
            <button
              type="button"
              className="rounded-md border px-4 py-2 text-sm font-medium disabled:opacity-50"
              disabled={loading || checkingName}
              onClick={() => { setName(savedName); setSaveFeedback('idle'); document.getElementById(`${id}-name`)?.focus(); }}
            >
              Descartar edição
            </button>
          )}
        </div>
        <p id={`${id}-name-feedback`} role="status" className="text-sm text-gray-700 dark:text-gray-300">
          {checkingName ? 'Conferindo o nome salvo…' : loading ? 'Salvando nome…' : saveFeedback === 'saved' ? 'Nome salvo.' : pendingName ? '' : draft.error ?? (draft.changed ? 'Você tem uma alteração de nome não salva.' : draft.hasDraft ? 'Apenas espaços foram alterados.' : '')}
        </p>
        {(saveFeedback === 'unconfirmed' || saveFeedback === 'check-error') && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {saveFeedback === 'check-error' ? 'Não foi possível consultar o nome salvo. Sua edição foi mantida.'
                : 'Não foi possível confirmar que o nome foi salvo. Confira antes de reenviar. Sua edição foi mantida.'}
            </p>
            <Button type="button" variant="outline" disabled={checkingName} onClick={()=>void verifySavedName()}>Conferir nome salvo</Button>
          </div>
        )}
        {saveFeedback === 'not-saved' && <div role="status" className="space-y-1 text-sm">
          <p>O nome salvo ainda é diferente. Sua edição foi mantida; agora você pode tentar salvar novamente.</p>
          <p className="break-words">Nome exibido na conta: <strong>{savedName || 'Não informado'}</strong>.</p>
        </div>}
      </form>
      <section className="mt-6 space-y-2 border-t pt-4 text-sm" aria-labelledby={`${id}-sign-in-methods`}>
        <h3 id={`${id}-sign-in-methods`} className="font-semibold">Formas de entrada vinculadas</h3>
        {methods.length ? <ul className="list-disc space-y-1 pl-5">{methods.map(method=><li key={method}>{method}</li>)}</ul>
          : <p>Não foi possível identificar uma forma de entrada conhecida nesta sessão.</p>}
        <p className="text-gray-600 dark:text-gray-400">Esta tela não altera suas formas de entrada.</p>
      </section>
    </div>
  );
}
