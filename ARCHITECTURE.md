# Arquitetura da Kurio

## Interface e rede

O TanStack Router controla as rotas, os parâmetros do catálogo e o redirecionamento das rotas privadas. O TanStack Query gerencia as consultas e mutations de sessão e pedidos. O Axios envia as chamadas REST, interceptadas pelo MSW quando os mocks estão habilitados. Os comandos e contratos REST implementados ficam no [README](README.md).

Consultas usam chaves que incluem os parâmetros relevantes. O catálogo e os detalhes repassam o sinal de cancelamento ao Axios. O tempo padrão de frescor é de 30 segundos e a sessão tem frescor zero. Falhas de consulta podem ser retomadas manualmente. O checkout requisita uma cotação nova antes de enviar o pedido, e o mock revalida a mesma cotação na criação.

## Sessão e carrinho

O mock persiste contas fictícias com verificadores PBKDF2 e salt em armazenamento local. A sessão pertence à aba e expira em uma hora. Logout troca o estado de sessão e remove do cache consultas de favoritos, cotação e pedidos. A retomada de rota privada após login preserva o destino e os parâmetros do checkout.

O carrinho guarda itens por NFT e edição, separando visitante e contas. Após autenticação, o carrinho de visitante é mesclado com o da conta usando o estoque atual. A persistência da mescla consome os itens do visitante e grava o carrinho da conta na mesma atualização. Quantidades são inteiras. Os preços e totais de cotação trafegam como strings em ETH.

## Pedidos

O checkout guarda a chave de idempotência e o corpo da tentativa na mesma aba antes de chamar a API. Em caso de perda da resposta, o reenvio usa os mesmos dados. O mock encontra tentativas por conta e chave e devolve o pedido original. O recibo consulta o pedido pela API e usa o snapshot de valores da confirmação. O carrinho subtrai as quantidades compradas e registra o identificador do pedido para aplicar a baixa uma vez.

## Limitações da versão atual

- A API de pedidos confirma no fluxo padrão. Cenários de recusa e transição de pendente para estado terminal ainda precisam ser implementados.
- Socket.IO, eventos com versão e reconciliação após reconexão estão pendentes.
- A persistência do carrinho ainda é local. Favoritos, perfil e carteiras ainda usam o armazenamento do protótipo.
- A interface usa os assets Kurio incluídos no repositório. A validação final de fidelidade aos frames do Figma segue pendente.
- A regressão visual e o Lighthouse têm configuração versionada em [audit](audit/README.md). A auditoria do build final e a verificação do deploy público estão pendentes.
