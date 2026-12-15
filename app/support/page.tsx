import Link from 'next/link';
import PublicHelpNav from '@/components/common/PublicHelpNav';

export const metadata = { title: 'Suporte | Divvy' };

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-slate-900 dark:text-white">
      <header className="border-b border-gray-200 px-4 py-4 dark:border-slate-700">
        <Link href="/" className="mx-auto block max-w-4xl font-bold">Divvy</Link>
      </header>
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-12">
        <h1 className="text-3xl font-bold">Suporte</h1>
        <p>O formulário de suporte está indisponível. Consulte as perguntas frequentes ou abra seu aplicativo de e-mail.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="space-y-2 rounded-lg border bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
            <h2 className="font-semibold">Encontre uma resposta</h2>
            <p className="text-sm">Veja como funcionam os grupos, despesas, convites e acertos.</p>
            <Link className="underline" href="/faq">Consultar perguntas frequentes</Link>
          </section>
          <section className="space-y-2 rounded-lg border bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
            <h2 className="font-semibold">Contato informado nos Termos</h2>
            <a className="break-all underline" href="mailto:support@divvy.app">support@divvy.app</a>
            <p className="text-sm">O link abre seu aplicativo de e-mail, sem enviar uma mensagem automaticamente. Não inclua senhas, códigos de acesso ou dados bancários.</p>
          </section>
        </div>
      </main>
      <footer className="mx-auto max-w-4xl px-4 pb-8 text-center text-sm"><PublicHelpNav active="/support" /></footer>
    </div>
  );
}
