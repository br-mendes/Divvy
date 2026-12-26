# PR de homologação financeira — proteção do Preview

A branch `atualizacao/2026-12-25-homologacao-financeira` tem deploy Git
automático **explicitamente desabilitado** em `vercel.json`. As demais
branches preservam a configuração vigente. Criar a branch em seu commit
final e a PR em rascunho, sem merge. O CI de PR não precisa de um deploy.
O bloqueio não deve ser retirado antes de Bruno aprovar o teste live isolado.

## Gate pré-PR

A base publicada verificada é `b5b4e537ac2eba76fed6f81135e0eaa24465faf0` na
branch `integrate/all-prs`. A homologação exige proteção de acesso da
Vercel e variáveis de backend/serviços separadas da produção; não assumir
que um Preview já está isolado só por usar uma URL diferente. Nunca
reutilizar projetos inativos de outras aplicações, mudar plano ou contratar
recursos. A criação ou configuração de um projeto de teste separado
requer aprovação do responsável e confirmação prévia de custo zero.

## Pré-requisitos para ativar uma prévia segura

1. Obter autorização explícita para ambiente e custo; projeto Supabase
   distinto com dados **sintéticos**. O conjunto histórico de migrations
   não é um bootstrap integral: reconciliar schema inicial, sem copiar
   dados reais; aplicar a sequência de sete migrations nesta base
   de homologação, conferir preflight, RLS e grants.
2. Configurar apenas a branch de homologação, sem tocar nas variáveis ou
   domínios de produção. Definir `DIVVY_PREVIEW_ISOLATED=1`,
   `DIVVY_PREVIEW_SUPABASE_URL` e `DIVVY_PREVIEW_SUPABASE_ANON_KEY` iguais
   às variáveis públicas do projeto isolado. Se serviço administrativo
   for necessário, configurar `DIVVY_PREVIEW_SERVICE_ROLE_KEY` e
   `SUPABASE_SERVICE_ROLE_KEY` com a **chave isolada** e nunca a publicar.
   Confirmar pela configuração do projeto que as chaves correspondem ao
   ambiente. A função de build não valida criptograficamente o provedor.
3. `NEXT_PUBLIC_APP_URL` e `NEXT_PUBLIC_SITE_URL` iguais à URL gerada
   e protegida da própria branch/commit Vercel, sem path ou barra final.
   Configurar a autorização de redirect da conta de teste somente nesse
   endereço. Habilitar variáveis de sistema Vercel se necessário; o guard
   rejeita origens que não correspondam ao endereço gerado. O teste live
   deve usar essa URL, não domínio de produção nem link compartilhado.
4. Não disponibilizar credenciais de Mailjet ou Resend no Preview.
   Desabilitar flags experimentais por padrão, ativá-las apenas nos casos
   de UAT isolados. A regra de previsão arquivada ainda não foi decidida.
   Convites com link local devem ser testados sem entrega a terceiros.
   Recuperação de senha Preview fica inativa até a flag pública
   `NEXT_PUBLIC_DIVVY_PREVIEW_RESET_ENABLED=1` e origem exata validada.
5. Manter Vercel Authentication ativa; não contornar login, criar links
   de bypass persistentes ou promover a URL. Retirar apenas o bloqueio
   de deploy da branch em nova revisão testada ou iniciar preview manual
   autorizado com variáveis de branch verificadas. Confirmar o SHA e
   ambiente na Vercel antes de uma sessão de homologação.

O build possui segunda barreira: em `VERCEL_ENV=preview` interrompe com
mensagem genérica sem expor valores se a configuração não for isolada.
Produção e CI local preservam comportamento anterior. Essa barreira
não substitui administração de autorização, isolamento físico de DB,
proteção de acesso, revisão dos envs ou a regra de branch desabilitada.

Referências: [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration),
[Environments](https://vercel.com/docs/deployments/environments),
[System environment variables](https://vercel.com/docs/environment-variables/system-environment-variables).
