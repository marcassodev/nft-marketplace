# NFT Marketplace

A aplicação está em desenvolvimento. O catálogo e o detalhe consultam uma API REST simulada no navegador com MSW.

## Desenvolvimento

```sh
npm ci --legacy-peer-deps
npm run dev
```

Os mocks ficam ativos por padrão no desenvolvimento. Configure `VITE_ENABLE_MOCKS=false` para desativá-los, ou `VITE_ENABLE_MOCKS=true` antes do build para gerar uma versão de demonstração com o worker. O host da demonstração precisa servir o arquivo `/mockServiceWorker.js` e direcionar acesso direto a rotas da aplicação para `index.html`.

Compras, favoritos e páginas da conta exigem autenticação no protótipo. Use dados fictícios. Cadastro, sessão e checkout funcionam pelos handlers MSW.

## API de sessão

As contas fictícias `lia@example.test` e `rui@example.test` usam a senha `Kurio-demo-2026`. Também é possível criar uma conta pelo formulário.

| Método e rota | Contrato |
| --- | --- |
| `GET /api/session` | Retorna `{ user }`, com `user: null` para visitante. Retorna 401 quando o token é inválido ou expirou. |
| `POST /api/session/register` | Recebe `{ name, email, password }` e retorna 201 com `{ user, token }`. Retorna 400 para dados inválidos e 409 para e-mail já cadastrado. |
| `POST /api/session/login` | Recebe `{ email, password }` e retorna 200 com `{ user, token }` ou 401 para credenciais inválidas. |
| `POST /api/session/logout` | Revoga o token atual e retorna 204. |
| `POST /api/session/expire` | Força a expiração do token no ambiente MSW e retorna 204. |

Envie `Authorization: Bearer <token>` nas chamadas autenticadas. O token desta demonstração dura uma hora e é guardado por aba em `sessionStorage` para sobreviver a recarregamentos. As contas locais armazenam apenas verificadores de senha PBKDF2 com salt. TanStack Query revalida a sessão ativa e remove cotações privadas e pedidos da conta anterior ao sair ou perder a sessão. A tela protegida mantém o destino original em `next`. Após login na mesma conta, o checkout retoma a tentativa pendente com a chave já registrada.

Para reproduzir a expiração, inicie uma compra em `/checkout?orderScenario=lost-response` e chame `POST /api/session/expire` com o token da aba enquanto o pedido estiver pendente. Entre novamente na mesma conta para recuperar o pedido. O serviço de sessão, os tokens e a persistência em armazenamento do navegador pertencem apenas à demonstração.

## Verificações

```sh
npm run typecheck
npm run lint
npm run build
npx playwright install chromium --no-shell
npm run test:e2e
```

O Playwright inicia o Vite com os mocks, executa os testes em Chromium e grava o relatório em `playwright-report/`. Os traces de falhas ficam em `test-results/`.

## API do catálogo

| Método e rota | Entrada | Resultado |
| --- | --- | --- |
| GET /api/nfts | `q`, `collection`, `sort`, `page` | Itens da página e total de páginas |
| GET /api/nfts/:id | Identificador estável do NFT | NFT com edições ou HTTP 404 |

Preços em ETH são strings decimais. A busca, a coleção e a ordenação reiniciam a paginação. O cache do TanStack Query usa os parâmetros da URL como chave e considera as consultas recentes por 30 segundos. O Axios recebe o sinal de cancelamento da consulta. A interface oferece nova tentativa manual depois de falha.

As artes em `public/kurio` foram geradas para o protótipo.

## API de cotação

`POST /api/quotes` recebe os identificadores de NFTs, as edições, as quantidades e um cupom opcional. O mock usa os preços e o estoque do catálogo para calcular subtotal, desconto, taxa de rede e total. A API de pedidos recalcula a cotação antes de aceitar a compra.

## API de pedidos

| Rota | Contrato |
| --- | --- |
| `POST /api/orders` | Recebe `{ reviewedQuote, provider }` e o cabeçalho `Idempotency-Key`. Responde com o pedido (201 na criação, 200 no reenvio). A mesma chave com conteúdo diferente, uma cotação alterada ou falta de estoque retornam 409. |
| `GET /api/orders/:key` | Consulta a tentativa na conta ativa. Retorna o estado `pending`, `confirmed` ou `declined` e o snapshot. Uma chave ausente ou de outra conta retorna 404. |

As duas rotas retornam 401 quando não há sessão de demonstração. Pedidos pendentes reservam estoque. A recusa libera a reserva e a confirmação mantém as unidades baixadas. O navegador guarda a referência da tentativa para retomar a consulta após recarregar a página. O carrinho aplica a baixa das quantidades compradas uma vez por pedido.

Com itens no carrinho e uma conta autenticada, abra `/checkout?orderScenario=declined` para simular uma recusa ou `/checkout?orderScenario=lost-response` para simular um timeout após a criação. No segundo cenário, recarregue a página enquanto o pagamento está pendente para recuperar o mesmo pedido. Ao testar um cupom, preserve o parâmetro `coupon` na URL. O acompanhamento recebe sinais pelo Socket.IO e consulta o estado do pedido na API.

## Cenários de tempo real

Com os mocks ativos, use os comandos abaixo no console do navegador ou execute `npx playwright test tests/realtime.spec.ts tests/orders.spec.ts`.

```js
// Com Emerald Ape #042 no carrinho ou no checkout, muda preço e estoque.
await fetch('/api/mock/realtime/nfts/orbit-1/standard', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ price: '2.25', available: 4, replay: true }),
})

// Com um pedido pendente, interrompe o Socket.IO da aba.
await fetch('/api/mock/realtime/pause', { method: 'POST' })
// Após o prazo de processamento do pedido, libera a reconexão.
await fetch('/api/mock/realtime/resume', { method: 'POST' })
```

Use `available: 0` para simular uma edição esgotada. `replay: true` entrega um evento duplicado e outro antigo após o atual. Um novo contexto de navegador restaura as fixtures do cenário. O transporte e a reconciliação estão documentados em [ARCHITECTURE.md](ARCHITECTURE.md).
