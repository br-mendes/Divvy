# Busca de despesas, membros e convites

- A busca encontra despesas já exibidas por descrição, categoria ou pagador. Não altera o período, o CSV nem os resultados da API.
- Cancelar a confirmação de remoção de membro não envia pedido. A interface impede envios simultâneos, distingue solicitação de remoção efetiva e confirma esta última relendo o grupo.
- A geração de convite aceita apenas links confirmados; resultado incerto bloqueia novo envio automático e explica que um novo link substitui o anterior. O modal não compartilha por conta própria.

Sem mudanças em API, regras de acesso, estrutura do banco ou permissões. Validações de interface usam dados fictícios; não foram removidos membros nem gerados convites reais.
