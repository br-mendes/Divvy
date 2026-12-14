# Divvy

Aplicação de divisão de despesas por grupo com Next.js, Supabase e Vercel.

## Documentação do projeto

- [Histórico de decisões, entregas e próximas prioridades](docs/historico.md)
- [Fluxo de atualização, aprovação, publicação e limpeza](docs/fluxo-de-atualizacao.md)
- [Inventário de branches antigas](docs/inventario-branches-2026-12-12.md)
- [Banco de dados, recuperação, rateios e convites](docs/operacao-financeira.md)

A produção da Vercel usa `integrate/all-prs`. Confira o destino dos PRs. Cada atualização passa por testes, retorno a Bruno e aprovação antes do merge.

## Desenvolvimento local

Use Node 24 e uma instância isolada do Supabase. Para os testes de banco, instale PostgreSQL, Bash e OpenSSL. Não versione os arquivos de ambiente.

1. Instale as dependências com
   `npm ci --ignore-scripts`
2. Configure somente as variáveis das integrações utilizadas em `.env.local`:
   - `NEXT_PUBLIC_APP_URL`
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `RESEND_API_KEY`
   - `NEXT_PUBLIC_RESEND_FROM_EMAIL`
3. Inicie o aplicativo com
   `npm run dev`
