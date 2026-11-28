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
