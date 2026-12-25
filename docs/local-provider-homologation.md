# Homologação isolada com Auth e PostgREST reais

Este ensaio usa os binários oficiais Supabase Auth v2.200.0 e PostgREST v18.0, PostgreSQL 17 (validado em 17.12), Node 24, Python >= 3.12 e Linux x86_64. É gratuito, executado em loopback. Não usa o projeto Supabase hospedado, chaves reais, Vercel, Mailjet ou dados de clientes. Não precisa de Docker nem do computador Windows.

## Preparação

Baixe os dois artefatos fixados diretamente dos repositórios oficiais e verifique os digests publicados nas páginas de releases. Não inclua os binários no Git.

```bash
mkdir -p /tmp/divvy-provider-artifacts
cd /tmp/divvy-provider-artifacts
curl --fail --location --output auth-v2.200.0-amd64.tar.xz \
  https://github.com/supabase/auth/releases/download/v2.200.0/auth-v2.200.0-amd64.tar.xz
curl --fail --location --output postgrest-v18.0-linux-static-x86-64.tar.xz \
  https://github.com/PostgREST/postgrest/releases/download/v18.0/postgrest-v18.0-linux-static-x86-64.tar.xz
printf '%s\n' \
  '99584134a45538a950f880ed53edc2a08164e08b1d5fd8c61afde968c856bb3f  auth-v2.200.0-amd64.tar.xz' \
  '28729c0247706677e65ceeeea73f39601eddcd86006721593c888dc031e93776  postgrest-v18.0-linux-static-x86-64.tar.xz' | sha256sum -c -
```

As páginas de origem são [Auth v2.200.0](https://github.com/supabase/auth/releases/tag/v2.200.0) e [PostgREST v18.0](https://github.com/PostgREST/postgrest/releases/tag/v18.0). O runner também verifica os digests antes de extrair. Ele recebe somente os arquivos compactados, não executáveis externos arbitrários.

Em uma cópia de código dedicada à homologação, sem arquivos de ambiente reais, produza um build com o **mesmo** gateway local usado no teste. A fonte Inter Latin oficial é auto-hospedada na candidata, sem fetch de Google Fonts pelo build. Preserve a configuração local e não reutilize um build produtivo.

```bash
npm ci
NEXT_TELEMETRY_DISABLED=1 \
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 \
NEXT_PUBLIC_SUPABASE_ANON_KEY=local-build-only \
NEXT_PUBLIC_APP_URL=http://localhost:55625 \
NEXT_PUBLIC_SITE_URL=http://localhost:55625 \
DIVVY_SETTLEMENT_LEDGER_ENABLED=1 DIVVY_RECURRING_ENABLED=1 \
DIVVY_EXPENSE_EDIT_ENABLED=1 DIVVY_PROFILE_PAYMENT_METHODS_ENABLED=1 \
npm run build
```

Não execute o runner com um build que contenha configuração de produção. O runner não constrói a aplicação nem altera o checkout: copia build, dependências e fixtures para um diretório temporário privado e usa somente as variáveis explicitamente construídas por ele. A chave local-build-only é uma string opaca fictícia, não um JWT; o gateway só remove essa string de autorização, nunca altera os JWTs reais de usuários. As sessões são emitidas pelo Auth local e os cookies pelo Next.

```bash
python3 scripts/test-local-provider.py \
  --repo "$PWD" \
  --provider-dir /tmp/divvy-provider-artifacts \
  --pg-bindir /caminho/postgresql/17/bin
```

Portas padrão: PostgreSQL 55621, Auth 55622, PostgREST 55623, gateway 54321, Next 55625. Se necessário, use --pg-port, --auth-port, --rest-port, --gateway-port e --app-port; mantenha o gateway correspondente ao build. A origem real da aplicação é http://localhost:55625 para corresponder ao NextRequest, sem desabilitar a validação de origem. Requisição de origem externa deve devolver 403. Reserve disco/memória para copiar dependências e build; use portas livres.

## O que foi comprovado

Com o build previamente validado da árvore integrada 46bab66b6caa8d7b057ca6e952f7b30952feca6e (BUILD_ID vk5O9JPWg2PMsBoH1uzyg), Auth executou suas migrations oficiais; três contas sintéticas foram cadastradas e autenticadas por senha. O fixture financeiro foi aplicado com schema Auth real e as sete migrations candidatas. PostgREST verificou JWTs reais, permissões/RLS e RPCs: emissão/prévia/aceite de convite, rollback ao divergir grupo revisado, leitura de saldo e CSV, recusa de visitante/ex-integrante/token adulterado. Saída histórica e reingresso conservaram as linhas financeiras.

O segundo trecho repetiu o login via SDK Supabase, gravou cookies SSR pelo endpoint /api/auth/session, consultou saldo e CSV pelos endpoints Next e executou saída e reingresso pelo aplicativo. A conta continuou autenticada após sair, mas o novo acesso ao grupo foi negado; os valores atribuídos por UUID e bytes do CSV para o integrante atual permaneceram iguais, e o reingresso não duplicou o histórico. Origem externa também foi negada. O fixture é sintético e o teste é de HTTP/SDK, não a experiência visual em um navegador.

No encerramento, cluster, processos, credenciais e logs internos privados são removidos. A saída registra checkpoints e falhas genéricas, sem JWTs, cookies, senhas ou corpo de resposta. Nunca anexar logs brutos dos serviços.

## Limites

O teste não homologa schema ou políticas reais de um projeto hospedado, rede pública, entrega de e-mail, confirmação de cadastro por e-mail real, Google OAuth, MFA real, Storage/links de anexos, navegador ou transporte máximo de 4 MiB/32 MiB. O Auth local autoconfirma apenas e-mails fictícios (sem SMTP) para obter tokens legítimos nesse provedor. O gateway é um encaminhador de prefixos em loopback para serviços reais, não emula o gateway hospedado/Kong. O build previamente aprovado foi reutilizado após uma tentativa independente bloquear no download de fonte Google; não se alterou código nem a política de origem para o testar.

Não publicar ou aplicar migrations no projeto hospedado apenas com este PASS.
