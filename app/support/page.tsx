import Link from 'next/link';
import PublicHelpNav from '@/components/common/PublicHelpNav';
import { supportDraft, supportTopics } from './accountHelp';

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
        <section className="space-y-3 rounded-lg border bg-white p-5 dark:border-slate-700 dark:bg-slate-800" aria-labelledby="account-help">
          <h2 id="account-help" className="text-lg font-semibold">Não consigo entrar na minha conta</h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="font-medium">Uso e-mail e senha</dt>
              <dd className="mt-1 space-y-2 text-sm">
                <p>Solicite um novo link e use o mais recente. Se não encontrar a mensagem, confira a pasta de spam.</p>
                <Link className="inline-block underline" href="/auth/reset">Redefinir minha senha do Divvy</Link>
              </dd>
            </div>
            <div>
              <dt className="font-medium">Uso o botão Entrar com Google</dt>
              <dd className="mt-1 space-y-2 text-sm">
                <p>Volte ao login do Divvy e escolha a mesma Conta Google usada antes. Se não conseguir entrar nessa Conta Google, recupere-a no próprio Google.</p>
                <Link className="inline-block underline" href="/auth/login">Voltar ao login do Divvy</Link>
              </dd>
            </div>
          </dl>
        </section>
        <details className="space-y-3 rounded-lg border bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
          <summary className="cursor-pointer font-semibold">Como conferir se o login com Google é legítimo?</summary>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Comece em <strong>divvyapp.online</strong> ou <strong>www.divvyapp.online</strong>, digitando o endereço no navegador se o link recebido parecer suspeito.</li>
            <li>Clique em <strong>Entrar com Google</strong>. Se pedirem a senha do Google no navegador, confira se a barra de endereço mostra <strong>accounts.google.com</strong> antes de digitar.</li>
            <li>O Google pode exibir o endereço técnico do serviço de autenticação, com final <strong>supabase.co</strong>. O endereço não é uma credencial e não basta para provar que o pedido veio do Divvy. Se o fluxo não começou no Divvy ou algo parecer estranho, feche a página e volte ao site oficial.</li>
          </ol>
        </details>
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="space-y-2 rounded-lg border bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
            <h2 className="font-semibold">Encontre uma resposta</h2>
            <p className="text-sm">Veja como funcionam os grupos, despesas, convites e acertos.</p>
            <Link className="underline" href="/faq">Consultar perguntas frequentes</Link>
          </section>
          <section className="space-y-2 rounded-lg border bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
            <h2 className="font-semibold">Contato informado nos Termos</h2>
            <a className="break-all underline" href="mailto:suporte@divvyapp.online">suporte@divvyapp.online</a>
            <p className="text-sm">O link abre seu aplicativo de e-mail, sem enviar uma mensagem automaticamente.</p>
            <p className="text-sm">Para começar um rascunho sem incluir dados da sua conta, escolha um assunto:</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {supportTopics.map(topic => <li key={topic.id}>
                <a className="inline-block py-1 underline" href={supportDraft(topic.id)}>Rascunho: {topic.label}</a>
              </li>)}
            </ul>
            <p className="text-sm">Não inclua senhas, códigos, links de recuperação ou dados bancários.</p>
          </section>
        </div>
      </main>
      <footer className="mx-auto max-w-4xl px-4 pb-8 text-center text-sm"><PublicHelpNav active="/support" /></footer>
    </div>
  );
}
