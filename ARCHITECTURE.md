# Arquitetura do marketplace

## Socket.IO e MSW

O `socket.io-client` usa Engine.IO sobre WebSocket com o caminho de mesma origem `/kurio-stream`. No modo de demonstração, o MSW intercepta o WebSocket no navegador e o `@mswjs/socket.io-binding` codifica os eventos Socket.IO. O bootstrap instala o interceptor antes de importar a aplicação, pois o Engine.IO captura o construtor de WebSocket ao carregar o módulo.

Após conectar, o cliente envia `stream.subscribe` com o token da sessão ou `null` para um visitante. O mock responde com `stream.ready` e só entrega eventos privados quando o token continua válido e pertence ao dono do pedido. Ao trocar conta, sair ou expirar a sessão, o cliente encerra a conexão anterior, libera os listeners e inicia uma nova assinatura quando aplicável.

| Evento | Dados | Efeito |
| --- | --- | --- |
| `nft.updated` | `{ id, resourceId, version }`, com o ID do NFT em `resourceId` | Atualiza o catálogo, o detalhe afetado e as cotações da sessão que contêm o NFT. |
| `order.updated` | `{ id, resourceId, version }`, com a chave da tentativa em `resourceId` | Atualiza somente a consulta do pedido daquela conta e tentativa. |

O cliente guarda a última versão por recurso e os IDs dos 512 eventos aceitos mais recentes na conexão da sessão. Eventos duplicados e versões menores ou iguais são descartados. As versões continuam registradas durante reconexões da mesma sessão. O TanStack Query cancela requisições atingidas e consulta novamente os recursos ativos via Axios. Após cada `stream.ready`, a reconciliação inclui catálogo, detalhes, cotações e pedidos ativos da sessão, cobrindo eventos perdidos. O evento só sinaliza a alteração. A resposta REST fornece preço, estoque, estado e recibo.

O mock persiste os ajustes de catálogo e os pedidos no armazenamento local e usa `BroadcastChannel` para distribuir eventos entre abas da mesma origem. Um pedido pendente reserva estoque. A recusa libera a reserva e a confirmação mantém a baixa. O mock deriva o estado terminal do prazo persistido, inclusive após refresh ou interrupção. O checkout revalida a cotação no `POST /api/orders` antes de aceitar a compra, inclusive durante uma perda do WebSocket.

O transporte de demonstração usa WebSocket direto no namespace padrão. O binding dispensa um servidor externo. A simulação oferece os eventos documentados, com WebSocket como único transporte e reconciliação via REST. A pausa fecha a conexão atual e retém a confirmação da assinatura até a retomada, afetando somente a aba de demonstração. Durante a interrupção, o checkout também oferece consulta manual do pedido pela API.

## Componentes de interface

Os componentes do registro shadcn/ui ficam em `src/components/ui`, com as cores, bordas e tipografia da Kurio. A ampliação do NFT usa Dialog, a ordenação usa Native Select e o checkout usa Radio Group e Button. O seletor preserva os controles nativos do navegador. O diálogo e o grupo de rádios usam os primitivos Radix para navegação por teclado e gerenciamento de foco.

O checkout mostra os dados do colecionador em todas as larguras e usa a mesma validação no formulário e no mock de pedidos. A escolha de uma carteira salva preenche rede, endereço e provedor. Também é possível editar esses dados para conectar outra carteira. A API simulada vincula a conexão ao token da sessão e exige o identificador da conexão ao criar um pedido. O navegador pede nova conexão para novos pedidos após recarregar o checkout. A recuperação de um pedido que já existe usa a chave de idempotência e independe da conexão atual.

## Carrinho e favoritos

MSW preserva os dados de demonstração já existentes no armazenamento local, com o carrinho do visitante separado dos carrinhos e favoritos associados a uma conta. A interface consulta e altera esses recursos via Axios e TanStack Query. O primeiro carregamento autenticado mescla o carrinho de visitante no handler sob uma trava, ajusta as quantidades ao estoque atual e consome o visitante na mesma gravação. As leituras seguintes usam o carrinho da conta. A versão do carrinho evita substituir uma resposta mais recente por outra que chegou atrasada.

A alteração de favorito cancela a consulta em andamento, atualiza o cache imediatamente e restaura a lista anterior se a API falhar. Ao concluir a mutação, o cliente reconcilia a lista com a API. O token da operação protege o cache contra respostas da sessão anterior. Logout e expiração removem o cache de carrinho e favoritos da conta anterior. Consultas podem ser repetidas manualmente. As mutações usam a política padrão sem retry automático.

## Cenários e testes de integração

Os controles de rede do MSW são configurados por aba com um caminho REST exato. O modo lento deixa a chamada seguir para o handler normal depois do atraso. Os modos de falha encerram a chamada antes de qualquer mutation. O reset remove o armazenamento da demonstração e reinicia o transporte de mock na aba. O recarregamento limpa o estado do cliente.

O Playwright abre duas abas na mesma origem com contas diferentes e usa clientes Socket.IO para registrar os eventos efetivamente recebidos. O teste confirma que uma segunda conta recebe o evento público de catálogo e não recebe o evento privado da compra. A consulta REST do mesmo pedido nessa segunda conta retorna 404.

## Perfil, senha e carteiras

Perfil e carteiras usam endpoints REST autenticados e chaves de cache que incluem a conta e o token. O logout e a troca de conta removem essas consultas do cache anterior. O checkout carrega os dois recursos antes de montar o formulário. O avatar fica nos dados simulados do perfil, com limite de 512 KB. Alterar a senha verifica o valor atual e substitui seu verificador PBKDF2 e salt na mesma conta. O e-mail de contato pode mudar independentemente da identificação de login.
