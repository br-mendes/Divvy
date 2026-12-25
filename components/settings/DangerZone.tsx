export default function DangerZone() {
  return (
    <section className="bg-white dark:bg-dark-900 rounded-xl shadow-sm border border-red-200 dark:border-red-900/50 p-6 md:p-8">
      <h2 className="text-xl font-bold text-red-600 dark:text-red-500 mb-4">Ações da conta</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
        A saída simultânea de todos os grupos está indisponível. Consulte as opções de saída em cada grupo.
      </p>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        A exclusão de conta por aqui está indisponível. Para exercer seus direitos de privacidade, contate{' '}
        <a className="underline" href="mailto:contato@divvyapp.online">contato@divvyapp.online</a>.
      </p>
    </section>
  );
}
