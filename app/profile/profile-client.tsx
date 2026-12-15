'use client';

import Link from 'next/link';
import ProfileForm from '@/components/settings/ProfileForm';

export default function ProfileClient() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Perfil</h1>
        <Link className="text-sm underline" href="/dashboard">Voltar ao painel</Link>
      </header>
      <ProfileForm />
    </main>
  );
}
