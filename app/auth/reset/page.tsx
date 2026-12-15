import Link from 'next/link';

export const metadata = {
  title: 'Recuperar senha - Divvy',
};

export default function ResetPasswordPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="bg-white p-8 rounded-lg shadow-sm border border-gray-200">
          <h1 className="text-xl font-semibold text-gray-900">Recuperar senha</h1>
          <p className="mt-2 text-sm text-gray-600">Esta página não solicita nem envia links de recuperação.</p>
          <dl className="mt-4 space-y-3 text-sm text-gray-700">
            <div>
              <dt className="font-semibold">Já recebi um link</dt>
              <dd>Abra o mais recente. Não compartilhe o link ou códigos de acesso.</dd>
            </div>
            <div>
              <dt className="font-semibold">Uso minha conta Google</dt>
              <dd>Volte ao login e escolha Entrar com Google. A senha do Google não é alterada pelo Divvy.</dd>
            </div>
            <div>
              <dt className="font-semibold">Uso e-mail e senha e não tenho um link</dt>
              <dd>Consulte o <Link className="font-medium underline" href="/support">suporte do Divvy</Link>.</dd>
            </div>
          </dl>

          <div className="mt-6 flex gap-3">
            <Link
              href="/auth/login"
              className="inline-flex items-center justify-center rounded-md bg-black text-white px-4 py-2 text-sm hover:opacity-90"
            >
              Ir para login
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Voltar
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
