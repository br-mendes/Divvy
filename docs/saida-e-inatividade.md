# 14/12/2026 — Saída e inatividade

Base: [PR #121](https://github.com/br-mendes/Divvy/pull/121), publicado na
homologação live. [Histórico de entregas](historico.md).

- **Saída manual.** O botão **Sair** fica no topo das áreas autenticadas.
  Um clique inicia a saída da sessão deste navegador. Uma falha mantém
  um aviso e permite tentar novamente.
- **Saída automática.** Após 15 minutos sem clique, toque, teclado ou
  gesto de rolagem, o Divvy bloqueia a interface, encerra a sessão pelo
  mesmo fluxo e indica o motivo no login. Se houver falha de rede, a
  interface permanece bloqueada e permite repetir a saída.
- **Abas.** Abas do mesmo endereço e sessão compartilham o horário de
  atividade quando o navegador permite armazenamento local. Foco, troca
  de aba e renovação de token não reiniciam o prazo. Ao voltar de uma
  aba suspensa ou reabrir o app, o prazo é conferido antes de registrar
  nova atividade. O timer não grava credenciais.
- **Limite.** O prazo é aplicado pelo aplicativo no navegador, não por
  uma expiração central em 15 minutos no Supabase. Com todas as abas
  fechadas, a verificação ocorre ao reabrir. O logout não encerra outras
  sessões independentes. [Contrato de signOut do Supabase](https://supabase.com/docs/reference/javascript/auth-signout).
- **Operação.** Sem migração, alterações de permissões ou contratação.
  Para reverter, publique a versão anterior. As regressões simulam o
  relógio, duas abas, recarga, renovação e repetição após falha, sem
  acessar sessões nem registros reais.
