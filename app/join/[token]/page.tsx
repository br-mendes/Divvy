import Link from 'next/link';
import { redirect } from 'next/navigation';
import { legacyInvitePath } from '@/lib/legacyInvitePath';

export default async function Join(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const destination = legacyInvitePath(token);
  if (destination) redirect(destination);
  return <main className="mx-auto max-w-lg space-y-5 p-6">
    <h1 className="text-2xl font-semibold">Link de convite inválido</h1>
    <p>Abra o link completo que você recebeu. Se ainda não funcionar, peça um novo convite à pessoa que enviou.</p>
    <Link className="underline" href="/dashboard">Meus grupos</Link>
  </main>;
}
