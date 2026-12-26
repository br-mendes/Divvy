# Divvy — prévia protegida e UAT sem dados reais

**Contrato de referência analisado:** árvore local `46bab66b6caa8d7b057ca6e952f7b30952feca6e`. Esta documentação não concede permissão de deploy, acesso a credenciais, alteração de banco nem promoção em produção. O runner passou somente a checagem de sintaxe e a autotestagem da política de rede; **não houve execução de navegador autenticado, Supabase Auth ou Storage real aqui**.

## 1. Antes de disponibilizar a PR em preview

| Gate | Critério de passagem |
|---|---|
| GitHub | Uma branch de atualização, PR em rascunho para `integrate/all-prs`. Anotar SHA e associação código/deploy. Não mergear, não promover e não atribuir domínio de produção. |
| Ambiente | Vercel **Preview** separado, não staged deployment de Production (que pode usar variáveis reais). Antes de push que dispare preview, conferir as variáveis efetivas da branch. Se a configuração vazar produção, interromper antes do deploy. |
| Proteção | Vercel Authentication com Standard Protection já habilitada ou ajuste especificamente autorizado. Janela privada/sessão Vercel sem acesso deve receber a tela de proteção, não o app. Bruno com autorização abre a prévia. Não tornar pública, não criar link de bypass, não contratar Password Protection, nem alterar regras de produção para contornar autenticação. |
| Dados | `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` da instância fictícia autorizada, **não** do projeto produtivo. Não copiar service-role, credenciais de e-mail, pagamento, admin ou backups reais. Identidades, buckets e dados de teste exclusivos. Se não houver instância isolada gratuita disponível, manter UAT live bloqueado e executar local quando autorizado; nunca substituir por produção. |
| Callbacks | `NEXT_PUBLIC_SITE_URL` da prévia exata e URL de retorno Auth correspondente somente no projeto de teste. Login Google/MFA exige provedor/usuários de teste separados e autorização; não reutilizar sessão Google/conta real de Bruno para um teste que faça gravação. E-mail de teste apenas em capturador local, sem Mailjet/Resend real. |
| Flags | Registrar valores efetivos de servidor e build. Para a leitura histórica proposta: `DIVVY_SETTLEMENT_LEDGER_ENABLED=1`, `DIVVY_RECURRING_RULES_ENABLED=0`, `DIVVY_RECURRING_ENABLED=0`, `DIVVY_PROFILE_PAYMENT_METHODS_ENABLED=0` e `NEXT_PUBLIC_DIVVY_ATTACHMENT_MUTATIONS_ENABLED=0`. A edição de despesas não está exposta na interface desta árvore; não pressupor uma flag inexistente. Não habilitar escrita ou regras de produto pendentes na prévia só para demonstrar. |
| Migrações | Aplicar exclusivamente ao banco fictício após aprovação, com as dependências e a ordem do [manual de homologação](homologacao-reconciliada-local.md). Conferir tipos DATE/UUID, ACL, RLS e limites de PostgREST, Auth e Storage. Não usar um dump de produção, nem repetir migrations históricas sem reconciliar o esquema. |

A Vercel documenta [environments](https://vercel.com/docs/deployments/environments), [Deployment Protection](https://vercel.com/docs/deployment-protection) e [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication): Standard Protection admite a prévia protegida e preserva a configuração do domínio de produção. O acesso autenticado à Vercel é uma camada **diferente** do Auth do Divvy. Não interpretar uma tela de proteção como falha de login da aplicação; usar sessão Vercel autorizada. Não imprimir tokens OIDC ou de bypass. Consulte [redirect URLs do Supabase](https://supabase.com/docs/guides/auth/redirect-urls) e [desenvolvimento local](https://supabase.com/docs/guides/local-development).

## 2. Fixture mínima para o teste, exclusivamente descartável

O arquivo [uat-divvy-fixture.example.json](uat-divvy-fixture.example.json) tem identificadores, textos e valores **fictícios**, sem senhas. Antes de executar, um operador autorizado prepara a instância de teste e cria as três identidades Auth `uat-owner@example.invalid`, `uat-former@example.invalid`, `uat-outsider@example.invalid`, já confirmadas no Auth fictício, sem disparar e-mail real. Preencher os respectivos perfis. Se a ferramenta Auth emitir UUIDs próprios, atualizar o manifesto, referências da fixture e o hash de CSV esperado independentemente; não editar a identidade de conta real.

- Grupo A: `UAT - Histórico A`, arquivado; atualmente apenas Owner. Ex-integrante presente na tabela de histórico, sem vínculo atual. Grupo B: `UAT - Isolado B`, exclusivamente do Outsider. Nenhum outro grupo, nenhuma outra conta, nenhuma obrigação pendente.
- Despesas DATE abaixo, BRL, categoria `other`, `locked=false`, IDs do exemplo conforme sufixo. Valores em reais, rateio exato. **Atribuição histórica não é autorização**.

| ID (sufixo) / dia | Descrição | Pagador / total | Rateio |
|---|---|---|---|
| 0101 / 01/12/2026 | UAT - Primeiro dia | Owner 20,00 | Owner 10,00; Former 10,00 |
| 0102 / 30/11/2026 | UAT - Fora do período | Owner 12,00 | Owner 12,00 |
| 0103 / 31/12/2026 | UAT - Último dia | Former 2,00 | Former 2,00 |

Acerto **sintético** confirmado de Former para Owner de 10,00 (1000 centavos), destinatário confirmou e data/id compatíveis. O saldo geral é zero para ambos. O filtro de dezembro considera duas despesas, sem acerto: Owner +10,00; Former -10,00, conciliação somente histórica, sem novo pagamento ao ex-integrante. CSV geral: 3 linhas + cabeçalho; dezembro: 2 linhas + cabeçalho, inclui ambas as extremidades. O CSV não muda pela busca, categoria ou ordenação da lista.

Crie o comprovante sintético associado à primeira despesa, usando o caminho e ID do manifesto, arquivo `uat-recibo.png`. Conteúdo conhecido (base64 pequeno, apenas uma imagem fictícia):

```text
iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWv8AAAAASUVORK5CYII=
```

Use a Storage API da instância fictícia, não uma inserção de bytes nas tabelas de metadados. Conferir SHA-256 do arquivo original, associação por ID/caminho, tipo e tamanho. O manifesto tem SHA independente dos bytes. A exclusão de histórico e a restauração de um backup real permanecem fora desta UAT.

**Não executar os testes de escrita numa base real.** O cenário de saída/reentrada efetivo, se autorizado, é preparação/suíte apartada em fixture descartável antes de congelar esse estado; não se deduz do teste de leitura da UAT. A regra de previsão histórica permanece separada e sem decisão.

## 3. Runner local automatizado, sem gravação financeira

Arquivo: `scripts/uat-readonly-local.mjs`. Bibliotecas Playwright e binários oficiais em diretório privado **já autorizado**. Não altera lockfile ou flags de segurança do navegador, não inicia Docker, não instala nada automaticamente. Consulte [Playwright Library](https://playwright.dev/docs/library) e [Browsers](https://playwright.dev/docs/browsers). A versão instalada precisa suportar `BrowserContext.routeWebSocket` e `Route.fetch({maxRedirects:0})`.

1. Na instância isolada, com armazenamento e Auth sintéticos, build da candidata exata com variáveis **locais** de teste (sem variáveis de produção ou segredos de serviços). Verificar árvore, lockfile e logs do build. Iniciar o Next somente em loopback no ambiente isolado, por exemplo `npm run start -- --hostname localhost --port 38191`. A origem da aplicação deve ser exatamente `http://localhost:38191`: o ensaio HTTP SSR observou que NextRequest pode normalizar o host 127.0.0.1 para localhost e recusar o Origin de POST do callback. O runner admite localhost canônico (verificando que todas as resoluções são loopback) ou IPv4 127.0.0.1 para app; prefira localhost para o contrato SSR. Instância Supabase local com gateway dedicado em `127.0.0.1:54321`. Não usar túneis, proxies para produção, ou porta encaminhada para projeto remoto.
2. Bloquear saída externa de **toda** a VM/rede de teste e do Next com controles autorizados; a política Playwright cobre requests das páginas e websockets interceptadas, não substitui firewall do host, nem prova o egress do servidor. Não executar junto a outros ambientes em uso. Não desligar sandbox/hardware security se o browser não iniciar.
3. Rodar somente com manifesto e confirmação explícita. O runner rejeita URL externa antes de lançar o browser; encerra Service Workers; intercepta redirects sem segui-los automaticamente; bloqueia POST/PUT/PATCH/DELETE financeiro ou de Storage, exceto Auth local (criação/renovação da sessão de teste) e a gravação de cookies SSR via POST exato em `/api/auth/session`, apenas Origin da aplicação, JSON contendo exclusivamente tokens válidos em forma e JWT com sujeito da conta fictícia esperada. A assinatura e a sessão continuam verificadas pelo Auth local; não confiar na decodificação do JWT como autenticação. O código atual do AuthProvider tenta inicializar o perfil ao entrar: o runner valida o payload do usuário fictício e **simula esse upsert** para não gravar nenhum perfil no banco. Isso não é aceitação real do upsert.
4. A checagem `--self-test` prova somente a política, sem rede/navegador. Para o ensaio, usar um processo privado com as variáveis a seguir. As senhas são fictícias; fornecê-las no processo com prompt local sem eco. Não armazená-las em JSON, terminal log, screenshot, HAR, gravação ou Git.

Exemplo PowerShell 7, em ambiente fictício autorizado (substitua caminhos e árvore do build após conferência):

```powershell
node scripts/uat-readonly-local.mjs --self-test
$env:DIVVY_UAT_ACK = 'I_CONFIRM_LOOPBACK_SYNTHETIC_FIXTURES'
$env:DIVVY_UAT_APP_ORIGIN = 'http://localhost:38191'
$env:DIVVY_UAT_SUPABASE_ORIGIN = 'http://127.0.0.1:54321'
$env:DIVVY_UAT_MANIFEST = 'C:\qa-privado\fixture-validado.json'
$env:DIVVY_UAT_PLAYWRIGHT_MODULE = 'C:\qa-privado\node_modules\playwright\index.mjs'
$env:DIVVY_UAT_CONTRACT_TREE = '46bab66b6caa8d7b057ca6e952f7b30952feca6e'
$env:DIVVY_UAT_BUILD_TREE = '46bab66b6caa8d7b057ca6e952f7b30952feca6e'
$env:DIVVY_UAT_ENGINE = 'chromium'
$env:DIVVY_UAT_VIEWPORT = 'desktop'
$env:DIVVY_UAT_RESULT = 'C:\qa-privado\uat-chromium-desktop.json'
$env:DIVVY_UAT_OWNER_PASSWORD = Read-Host 'Senha fictícia Owner' -MaskInput
$env:DIVVY_UAT_FORMER_PASSWORD = Read-Host 'Senha fictícia Former' -MaskInput
$env:DIVVY_UAT_OUTSIDER_PASSWORD = Read-Host 'Senha fictícia Outsider' -MaskInput
try { node scripts/uat-readonly-local.mjs --run }
finally {
  Remove-Item Env:DIVVY_UAT_OWNER_PASSWORD,Env:DIVVY_UAT_FORMER_PASSWORD,Env:DIVVY_UAT_OUTSIDER_PASSWORD
}
```

Repetir em processo separado para `DIVVY_UAT_ENGINE=chromium/firefox/webkit`, `DIVVY_UAT_VIEWPORT=desktop/mobile` com arquivo de resultado novo. O cenário mobile automatizado usa viewport de 375px e touch; não equivale a Safari no iPhone nem a aparelho físico. O runner registra somente etapas/status, total de bloqueios e referência da árvore informada pelo operador. **O campo da árvore não prova sozinho a identidade do servidor**; guardar recibo de build e comparar SHA separadamente. `DIVVY_UAT_CONTRACT_TREE` é explícito e deve coincidir com `sourceTree` do manifesto, que inicialmente registra a árvore anterior de referência. Se a PR receber os arquivos de documentação ou runner, informar a árvore final efetivamente compilada em `DIVVY_UAT_BUILD_TREE`. Para uma nova revisão de aplicação, revalidar o contrato e a fixture antes de ajustar a árvore de referência; não reaproveitar evidência antiga. Um bloqueio de navegação, browser ausente, tráfego de escrita inesperado, falta de fixture, erro de API ou divergência de bytes é FAIL/inconclusivo, não PASS parcial.

## 4. Roteiro de homologação da prévia para Bruno

Fazer primeiro com os mesmos usuários sintéticos em ambiente autorizado. Um preview remoto não deve ser acessado por este runner, que só aceita loopback. Capturar evidência em ambiente privado sem expor token assinado, cookie, OTP, senha, identificadores reais, nem cópia de comprovantes reais. Confirmar prévia protegida e SHA antes de abrir.

| Etapa (desktop e Android) | Resultado objetivo |
|---|---|
| 1. Login Owner por e-mail e senha | Chegar em Grupo A; atualizar a página mantém a sessão. `/api/auth/session` autenticado. Login errado dá erro PT-BR, sem rota protegida. Auth e perfil reais de teste separados do mock de perfil do runner. |
| 2. Grupo e histórico | Apenas grupo A no painel. Grupo B negado; A arquivado, + Nova despesa desabilitada. Membros ativos: apenas Owner. Ex-integrante não consta como participante atual nem aparece como destinatário de pagamento. |
| 3. Saldos | Aba Saldos geral: 3 despesas, 0,00 para ambos com acerto confirmado. Intervalo 01/12–31/12: 2 despesas, +10,00 e -10,00, cálculo histórico sem opção de pagar/copiar transferência executável ao ex-integrante. |
| 4. CSV | Exportar tudo e dezembro, comparar hashes do manifesto, BOM UTF-8, CRLF, cabeçalho PT-BR, IDs únicos, valores e datas exatas. Abrir o CSV somente no dispositivo de teste; nenhuma linha de outro grupo. |
| 5. Storage | Na primeira despesa, abrir comprovantes, preparar link, conferir bytes/hash do PNG fictício. Grupo arquivado e comprovante legado em leitura: não há adicionar/remover. Link temporário não aparece em logs. |
| 6. Acesso separado | Sair, usar Former em janela/sessão nova, verificar ausência de A, ler status próprio da saída (`left`) e tentar URLs de A: 403/404, nenhum saldo, CSV nem novo link. Outsider acessa só B; nega A. **Links emitidos antes da saída** podem durar até o prazo (5 min); não prometer revogação retroativa nem tentar anular cópia já baixada. |
| 7. Recuperação | Runner injeta 503 e 401 na leitura de saldo e valida mensagem adequada, sem dados obsoletos, recuperação explícita por “Tentar novamente”. Limpar sessão em browser descartável deve voltar a login e negar APIs. Uma sessão realmente expirada/revogada no Auth fictício e entre dispositivos precisa ensaio separado. |
| 8. UX, teclado e mobile | Tela 375 px sem scroll horizontal global, navegação por seletor Seção do grupo; desktop navega por abas/foco. Teclado alcança todos links e botões, foco visível, alertas PT-BR e modal sem perda de contexto. Conferir Chrome, Firefox, WebKit e Android real; não confundir viewport emulado com acessibilidade física. |
| 9. Admin/MFA e callbacks | Em prévia/fake Auth distintos, sem sessão o admin é negado, usuário comum sem privilégio é negado, admin fictício exige MFA válida; callback Google **apenas com cliente de teste autorizado**, retorno à URL exata, cancelamento/expiração voltam ao login sem token na URL. Sem enviar e-mail real, não ativar autenticação em produção por este ensaio. |
| 10. Regressão com escrita (outro ensaio, autorizado e descartável) | Só em instância fictícia: criar despesa/idempotência, confirmar acerto por duas contas, sair/reentrar quando zerado, comparar CSV e saldos antes/depois/reentrada, concorrência e anexos sem duplicidade. O runner desta entrega **não** executa essas escritas, admin remoção/conta, nem fechamento real. |

**Não promover** ainda que todas as leituras sejam verdes. Registrar SHA/URL da prévia, resultados por browser e perfil, evidências não sensíveis e pendências reais. Uma autorização posterior de produção é separada; prever backup/restauração, rollout de SQL e reversão coordenados. O histórico de revisão e a PR devem permanecer em rascunho até Bruno aprovar o SHA testado.

## 5. Falhas que bloqueiam imediatamente o teste

- Variável ou callback aponta para produção, navegador recebeu resposta de serviço desconhecido, ou prévia está pública.
- Projeto de teste sem fixture comprovada, usuário não sintético, cookie reaproveitado de produção, recurso pago ou tentativa de escrita fora do ensaio.
- Autorização incorreta, resposta 200 em negação, saldo/CSV diverge, Storage retorna bytes incorretos, UI exibe links/seleções antigas após perda de sessão.
- Falha de renderer, binário ou sandbox; executar somente em computador autorizado compatível, sem contornar as restrições. Registrar o que não foi executado.
