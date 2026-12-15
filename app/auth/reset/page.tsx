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
          <p className="text-sm text-gray-600 mt-2">
            Ainda não é possível solicitar um link de recuperação por esta página. Se você já recebeu um link, abra o mais recente. Se usa a opção Entrar com Google, volte ao login e escolha essa opção.
          </p>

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
