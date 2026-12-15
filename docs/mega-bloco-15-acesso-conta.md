# 15 melhorias de acesso e conta

## Entrada e cadastro
1. Links entre os formulários preservam o destino interno, inclusive ao abrir outra aba.
2. Ao voltar da navegação para o Google e o navegador restaurar a página, o formulário volta a aceitar nova tentativa sem reenviar.
3. A tela informa qual método está em andamento e direciona o foco ao erro.

## Retorno do Google
4. O Divvy deixou de pedir acesso offline e de forçar consentimento recorrente, pois usa sua própria sessão, não os tokens de acesso a APIs do Google.
5. Uma recusa do provedor mostra orientação local e mantém a rota interna de retorno, sem exibir mensagens técnicas do provedor.
6. A tela só avança após confirmação da sessão pelo servidor. Em falha ou demora, libera nova tentativa explícita e cancela requisições, timers e ouvintes da tentativa anterior.

## Recuperação
7. A ajuda distingue recuperação por senha, entrada pelo Google e link vencido.
8. Erro de preenchimento leva ao campo correspondente; erros conhecidos têm orientação sem expor a mensagem bruta.
9. A senha só é apresentada como salva após confirmação no retorno; os campos são limpos e a pessoa escolhe quando continuar.

## Perfil
10. Validação informa nome inválido e diferencia dados não salvos.
11. Após uma resposta inconclusiva, a tela trava outra gravação até verificar o valor e a conta da tentativa anterior.
12. O perfil identifica métodos de acesso conhecidos sem expor seus identificadores nem presumir que e-mail implica senha.

## Suporte
13. Instruções e atalhos diferenciam problemas de login por Google e por senha.
14. Checklist explica como reconhecer a página de conta Google e se proteger de pedidos indevidos de credenciais.
15. O usuário pode abrir um rascunho de suporte adequado ao tipo de problema no seu próprio e-mail, sem envio automático ou dados preenchidos.

## Endereço do Supabase no Google

O endereço mostrado no fluxo OAuth atual é o host público do projeto, não
o nome do repositório ou uma credencial. O cliente web usa esse endereço.
Domínio personalizado melhora a identificação da marca, não substitui
restrição de acesso, políticas por linha nem proteção de chaves privadas.
O Supabase exige plano pago e adicional para o domínio e mantém o host original.
A alternativa com o botão oficial Google Identity Services e troca por ID
token precisaria de teste em prévia, marca/origens Google verificadas e
validação de nonce e da mesma identidade do Divvy em ambos os domínios.
Não foi alterado host, DNS, credencial, app OAuth, schema ou permissão.

- [Login Google no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Domínio personalizado](https://supabase.com/docs/guides/platform/custom-domains)
- [Verificação da marca no Google](https://developers.google.com/identity/verification/authentication-policy-compliance)
- [Credenciais e origens do Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)

## Validação e reversão

Rodar CI, smoke HTTP e testes de navegador com resultados e identidades
fictícios. Não autorizar, revogar ou trocar contas Google reais durante
testes. Reverter o merge e validar os domínios para desfazer o lote; não
há migração nem contratação de recurso.
